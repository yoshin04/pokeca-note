import { sourceURL } from "./source-policy.mjs";
const uuid = (s) =>
  typeof s === "string" &&
  /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(s);
const reply = (status, body) =>
  new globalThis.Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "X-Frame-Options": "DENY",
      "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
    },
  });
async function boundedJSON(request) {
  if (
    !/^application\/json(?:;|$)/i.test(
      request.headers.get("Content-Type") ?? "",
    )
  )
    throw Error("invalid_request");
  if (Number(request.headers.get("Content-Length")) > 4096)
    throw Error("invalid_request");
  const reader = request.body?.getReader();
  if (!reader) throw Error("invalid_request");
  let size = 0,
    text = "";
  const decoder = new globalThis.TextDecoder();
  let timer;
  const expired = new Promise((_, reject) => {
    timer = globalThis.setTimeout(() => reject(Error("invalid_request")), 5000);
  });
  try {
    while (true) {
      const { done, value } = await Promise.race([reader.read(), expired]);
      if (done) break;
      size += value.byteLength;
      if (size > 4096) throw Error("invalid_request");
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    return JSON.parse(text);
  } finally {
    globalThis.clearTimeout(timer);
    void reader.cancel().catch(() => {});
  }
}
export async function collectionControl(
  request,
  env,
  fetcher = globalThis.fetch,
) {
  try {
    const origin = new globalThis.URL(request.url).origin;
    if (!["GET", "POST"].includes(request.method))
      return reply(405, { error: "method_not_allowed" });
    if (request.method === "POST" && request.headers.get("Origin") !== origin)
      return reply(403, { error: "same_origin_required" });
    const authorization = request.headers.get("Authorization") ?? "";
    if (!/^Bearer [A-Za-z0-9_.-]{20,8192}$/.test(authorization))
      return reply(401, { error: "login_required" });
    if (
      !/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(
        env.COLLECTION_SUPABASE_URL ?? "",
      ) ||
      !env.COLLECTION_PUBLISHABLE_KEY
    )
      return reply(503, { error: "not_configured" });
    async function rpc(name, args) {
      const response = await fetcher(
        env.COLLECTION_SUPABASE_URL + "/rest/v1/rpc/" + name,
        {
          method: "POST",
          redirect: "error",
          signal: globalThis.AbortSignal.timeout(8000),
          headers: {
            apikey: env.COLLECTION_PUBLISHABLE_KEY,
            Authorization: authorization,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(args),
        },
      );
      if (!response.ok) {
        const e = await response.json().catch(() => ({}));
        throw Error(
          [401, 403].includes(response.status)
            ? "admin_required"
            : e.code === "54000"
              ? "rate_limited"
              : e.code === "55000"
                ? "already_running"
                : "collection_unavailable",
        );
      }
      return response.status === 204 ? null : response.json();
    }
    const url = new globalThis.URL(request.url),
      target = url.searchParams.get("run");
    if (target && !uuid(target))
      return reply(400, { error: "invalid_request" });
    const status =
      request.method === "GET"
        ? await rpc("collection_status", { target: target || null })
        : await rpc("collection_authorize", {});
    const configured = env.METAGAME_COLLECTION_ENABLED === "true",
      manualReady = configured && Boolean(env.COLLECTION_GITHUB_TOKEN);
    if (request.method === "GET")
      return reply(200, {
        ...status,
        automationConfigured: configured,
        manualConfigured: manualReady,
      });
    if (!configured) return reply(503, { error: "collection_disabled" });
    const body = await boundedJSON(request);
    if (body.action === "confirm") {
      if (
        !uuid(body.run) ||
        !uuid(body.request) ||
        !Array.isArray(body.candidates) ||
        !body.candidates.length ||
        body.candidates.length > 40 ||
        body.candidates.some((x) => !uuid(x))
      )
        return reply(400, { error: "invalid_request" });
      return reply(
        200,
        await rpc("collection_confirm", {
          target: body.run,
          candidates: body.candidates,
          request_key: body.request,
        }),
      );
    }
    if (
      body.action !== "enqueue" ||
      !uuid(body.request) ||
      (body.retry && !uuid(body.retry))
    )
      return reply(400, { error: "invalid_request" });
    if (!manualReady) return reply(503, { error: "runner_not_configured" });
    const source = body.url ? sourceURL(body.url).url : null;
    const id = await rpc("collection_enqueue", {
      request_key: body.request,
      source_url: source,
      retry_of: body.retry || null,
    });
    try {
      const response = await fetcher(
        "https://api.github.com/repos/yoshin04/pokeca-note/actions/workflows/metagame-collection.yml/dispatches",
        {
          method: "POST",
          redirect: "error",
          signal: globalThis.AbortSignal.timeout(8000),
          headers: {
            Authorization: "Bearer " + env.COLLECTION_GITHUB_TOKEN,
            Accept: "application/vnd.github+json",
            "Content-Type": "application/json",
            "User-Agent": "pokeca-note-collection",
            "X-GitHub-Api-Version": "2022-11-28",
          },
          body: JSON.stringify({ ref: "main", inputs: { run_id: id } }),
        },
      );
      if (response.status !== 204) throw Error("runner_unavailable");
    } catch {
      await rpc("collection_dispatch_failed", { target: id });
      return reply(503, { error: "runner_unavailable", run: id });
    }
    return reply(202, { run: id, status: "queued" });
  } catch (error) {
    const code = [
      "invalid_request",
      "unsupported_url",
      "admin_required",
      "rate_limited",
      "already_running",
      "collection_unavailable",
    ].includes(error.message)
      ? error.message
      : "collection_unavailable";
    return reply(
      code === "admin_required"
        ? 403
        : code === "rate_limited"
          ? 429
          : code === "already_running"
            ? 409
            : code === "invalid_request" || code === "unsupported_url"
              ? 400
              : 503,
      { error: code },
    );
  }
}
