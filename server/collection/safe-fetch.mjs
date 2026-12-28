import { Buffer } from "node:buffer";
import { setTimeout, clearTimeout } from "node:timers";
import https from "node:https";
import dns from "node:dns";
import net from "node:net";
import { sourceURL } from "./source-policy.mjs";
const blocked = new net.BlockList();
for (const [ip, bits] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
])
  blocked.addSubnet(ip, bits, "ipv4");
export const publicIPv4 = (ip) =>
  net.isIP(ip) === 4 && !blocked.check(ip, "ipv4");
export function pinnedLookup(host, options, callback) {
  dns.lookup(host, { all: true, family: 4 }, (err, rows) => {
    if (err) return callback(err);
    if (!rows.length || rows.some((r) => !publicIPv4(r.address)))
      return callback(Error("unsafe_dns"));
    callback(
      null,
      options?.all ? rows : rows[0].address,
      options?.all ? undefined : 4,
    );
  });
}
/** No ambient proxy/agent, auth, cookie, Referer or redirects. DNS is validated and pinned in this connection. */
export async function boundedFetch(
  input,
  {
    purpose = "article",
    consume,
    lookup = pinnedLookup,
    maxBytes = 3_000_000,
    timeoutMs = 8000,
  } = {},
) {
  const { url } = sourceURL(input, purpose);
  if (!consume) throw Error("budget_required");
  await consume();
  return new Promise((resolve, reject) => {
    let done = false,
      req;
    const finish = (err, value) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (err) {
        req?.destroy();
        reject(err);
      } else resolve(value);
    };
    const timer = setTimeout(() => finish(Error("fetch_timeout")), timeoutMs);
    req = https.get(
      url,
      {
        agent: false,
        lookup,
        headers: {
          "User-Agent":
            "pokeca-note/1.0 (+https://github.com/yoshin04/pokeca-note)",
          Accept:
            purpose === "feed"
              ? "application/rss+xml, application/xml"
              : "text/html, text/plain",
          "Accept-Encoding": "identity",
        },
      },
      (res) => {
        if (res.statusCode === 404 && purpose.includes("robots")) {
          res.resume();
          return finish(null, "");
        }
        if (res.statusCode !== 200) {
          res.resume();
          return finish(
            Error(
              [401, 403, 429].includes(res.statusCode)
                ? "source_refused"
                : "source_http_" + res.statusCode,
            ),
          );
        }
        if (res.headers.location) {
          res.resume();
          return finish(Error("redirect_refused"));
        }
        const encoding = res.headers["content-encoding"];
        if (encoding && encoding !== "identity") {
          res.resume();
          return finish(Error("unsupported_encoding"));
        }
        if (
          !/^(text\/(html|plain|xml)|application\/(rss\+xml|xml))(;|$)/i.test(
            res.headers["content-type"] ?? "",
          )
        ) {
          res.resume();
          return finish(Error("unexpected_content_type"));
        }
        if (Number(res.headers["content-length"]) > maxBytes) {
          res.resume();
          return finish(Error("response_too_large"));
        }
        let size = 0;
        const chunks = [];
        res.on("data", (chunk) => {
          size += chunk.length;
          if (size > maxBytes) return finish(Error("response_too_large"));
          chunks.push(chunk);
        });
        res.on("error", (e) => finish(e));
        res.on("end", () => {
          let text;
          try {
            text = new globalThis.TextDecoder("utf-8", { fatal: true }).decode(
              Buffer.concat(chunks),
            );
          } catch {
            return finish(Error("unsupported_encoding"));
          }
          if (
            /<title[^>]*>\s*(Just a moment|Access Denied|CAPTCHA)/i.test(
              text,
            ) ||
            /id=["']challenge-form["']/i.test(text)
          )
            return finish(Error("challenge_refused"));
          finish(null, text);
        });
      },
    );
    req.on("error", (e) => finish(e));
  });
}
