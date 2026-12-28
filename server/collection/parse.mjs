import { Buffer } from "node:buffer";
import { parseDocument } from "htmlparser2";
import { sourceURL } from "./source-policy.mjs";
const skip = new Set(["script", "style", "blockquote", "noscript"]);
const txt = (n) =>
  n.type === "text"
    ? n.data
    : skip.has(n.name)
      ? ""
      : (n.children ?? []).map(txt).join("");
const clean = (s) => s.replace(/\s+/g, " ").trim();
function walk(n, fn) {
  if (skip.has(n.name)) return;
  fn(n);
  for (const c of n.children ?? []) walk(c, fn);
}
function find(n, p) {
  let answer;
  walk(n, (x) => {
    if (!answer && p(x)) answer = x;
  });
  return answer;
}
function ancestor(n, p) {
  for (let x = n.parent; x; x = x.parent) if (p(x)) return x;
}
const rank = (s) => {
  s = s.normalize("NFKC");
  return /準優勝/.test(s)
    ? 2
    : /優勝/.test(s)
      ? 1
      : Number(s.match(/(?:TOP|ベスト|o_0*)(4|8|16)\b/i)?.[1]) || null;
};
const validDate = (s) =>
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  new Date(s + "T00:00:00Z").toISOString().slice(0, 10) === s;
function articleDate(doc, url, title) {
  const path = new globalThis.URL(url).pathname.match(
    /cityleague(\d{4})(\d{2})(\d{2})/,
  );
  if (path) return `${path[1]}-${path[2]}-${path[3]}`;
  const published = find(
    doc,
    (n) =>
      n.name === "meta" && n.attribs?.property === "article:published_time",
  )?.attribs?.content;
  const md = title.match(/(?:(20\d{2})[年/.-])?(\d{1,2})[月/.-](\d{1,2})/);
  if (!published || !md || !/^\d{4}-\d{2}-\d{2}T/.test(published))
    throw Error("event_date_unknown");
  const year = Number(published.slice(0, 4)),
    month = md[2].padStart(2, "0"),
    date = md[3].padStart(2, "0");
  const choices = (md[1] ? [Number(md[1])] : [year - 1, year, year + 1])
    .map((y) => `${y}-${month}-${date}`)
    .filter((d) => {
      try {
        return (
          validDate(d) &&
          Math.abs(Date.parse(d) - Date.parse(published.slice(0, 10))) <=
            7 * 86400000
        );
      } catch {
        return false;
      }
    });
  if (choices.length !== 1) throw Error("event_date_unknown");
  return choices[0];
}
export function parseFeed(html, source) {
  if (Buffer.byteLength(html) > 3_000_000) throw Error("feed_too_large");
  const doc = parseDocument(html, { xmlMode: true, decodeEntities: true }),
    items = [];
  if (!find(doc, (n) => n.name === "rss"))
    throw Error("feed_structure_unknown");
  walk(doc, (n) => {
    if (n.name !== "item") return;
    const title = clean(txt(find(n, (x) => x.name === "title") ?? {}));
    const link = clean(txt(find(n, (x) => x.name === "link") ?? {}));
    const published = clean(txt(find(n, (x) => x.name === "pubDate") ?? {}));
    if (
      !/シティリーグ/.test(title) ||
      /ジュニア|シニア|エクストラ|殿堂/.test(title)
    )
      return;
    try {
      const u = sourceURL(link);
      if (u.source === source) items.push({ url: u.url, published, title });
    } catch {
      /* Non-target article, not an arbitrary fetch. */
    }
  });
  if (items.length > 20) throw Error("feed_item_limit");
  return items;
}
export function parseArticle(html, input) {
  const { url, source } = sourceURL(input);
  if (Buffer.byteLength(html) > 3_000_000) throw Error("article_too_large");
  const doc = parseDocument(html, { decodeEntities: true });
  const title = clean(txt(find(doc, (n) => n.name === "h1") ?? {}));
  if (
    !/シティリーグ/.test(title) ||
    /ジュニア|シニア|エクストラ|殿堂/.test(title)
  )
    throw Error("unsupported_article");
  const date = articleDate(doc, url, title);
  if (!validDate(date)) throw Error("event_date_unknown");
  const events = [],
    pagination = [];
  let heading = "",
    subheading = "",
    lastImageAlt = "",
    current;
  const body = find(doc, (n) =>
    /(?:^|\s)entry-content(?:\s|$)/.test(n.attribs?.class ?? ""),
  );
  if (!body) throw Error("unsupported_article");
  const excluded = (n) =>
    /wp-block-embed|blogcard|related-entry|related-entries/.test(
      n.attribs?.class ?? "",
    ) ||
    Boolean(
      ancestor(n, (x) =>
        /wp-block-embed|blogcard|related-entry|related-entries/.test(
          x.attribs?.class ?? "",
        ),
      ),
    );
  // Pagination is a sibling of entry-content on the current providers.
  walk(ancestor(body, (n) => n.name === "article") ?? body, (n) => {
    if (
      n.name !== "a" ||
      excluded(n) ||
      !(n.attribs?.class ?? "").includes("post-page-numbers")
    )
      return;
    try {
      const next = sourceURL(new globalThis.URL(n.attribs.href, url).href);
      if (next.source === source) pagination.push(next.url);
    } catch {
      pagination.push("unsupported");
    }
  });
  walk(body, (n) => {
    // Exclude all state changes, including event/heading/image, before reading anchors.
    if (excluded(n)) return;
    if (n.name === "h2") {
      heading = clean(txt(n)).slice(0, 160);
      current = undefined;
      subheading = "";
      lastImageAlt = "";
    }
    if (n.name === "h3") subheading = clean(txt(n));
    if (n.name === "img") lastImageAlt = clean(n.attribs?.alt ?? "");
    if (n.name !== "a") return;
    const href = n.attribs?.href ?? "";
    const official = href.match(
      /^https:\/\/players\.pokemon-card\.com\/event\/detail\/(\d{4,20})\/result\/?$/,
    );
    if (official) {
      current = {
        eventId: official[1],
        date,
        title: heading,
        results: [],
        sourceURL: url,
        issues: [],
      };
      events.push(current);
      return;
    }
    const deck = href.match(
      /^https:\/\/www\.pokemon-card\.com\/deck\/(?:confirm|deckView|result)\.html\/deckID\/([A-Za-z0-9-]{1,50})\/?$/,
    );
    if (
      !deck ||
      !current ||
      ancestor(n, (x) => /wp-block-embed|blogcard/.test(x.attribs?.class ?? ""))
    )
      return;
    const figure = ancestor(n, (x) => x.name === "figure");
    if (
      !figure &&
      !(
        source === "meshi" &&
        ancestor(n, (x) => /pm-deck-links/.test(x.attribs?.class ?? ""))
      )
    ) {
      current.issues.push("result_structure_unknown");
      return;
    }
    const image = find(n, (x) => x.name === "img"),
      alt = clean(image?.attribs?.alt ?? lastImageAlt);
    const caption = clean(
      txt(find(figure ?? {}, (x) => x.name === "figcaption") ?? {}),
    );
    const classification =
      alt.match(
        /^(?:優勝|準優勝|ベスト[0-9０-９]+|TOP[0-9０-９]+)\s+(.+?)のデッキリスト$/,
      )?.[1] ?? null;
    const rankCaption = /^(?:優勝|準優勝|TOP(?:4|8|16))$/.test(
      caption.normalize("NFKC"),
    )
      ? caption
      : "";
    const rawClassification = classification ? alt : rankCaption;
    let placement = rank(alt) || rank(caption) || rank(subheading);
    for (let a = figure; !placement && a; a = a.parent)
      placement = rank(a.attribs?.class ?? "");
    if (
      [...String(classification || rawClassification)].some(
        (c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127,
      ) ||
      (classification?.length ?? 0) > 120 ||
      (alt || caption || subheading).length > 160
    )
      throw Error("classification_unbounded");
    current.results.push({
      deckId: deck[1],
      rank: placement,
      family: classification || null,
      rawClassification,
      url,
    });
  });
  if (!events.length || events.length > 40)
    throw Error("event_boundary_missing");
  for (const e of events) {
    if (
      e.results.length !== 16 ||
      new Set(e.results.map((r) => r.deckId)).size !== 16
    )
      e.issues.push("incomplete_results");
    const ranks = e.results.map((r) => r.rank).sort((a, b) => a - b);
    if (
      JSON.stringify(ranks) !==
      JSON.stringify([1, 2, 4, 4, 8, 8, 8, 8, 16, 16, 16, 16, 16, 16, 16, 16])
    )
      e.issues.push("ranking_unknown");
    if (e.results.some((r) => !r.rawClassification))
      e.issues.push("classification_raw_missing");
    if (e.results.some((r) => !r.family))
      e.issues.push("classification_missing");
    if (!e.title) e.issues.push("event_title_unknown");
  }
  return {
    events,
    pagination: [...new Set(pagination)].filter((x) => x !== url),
    date,
    source,
  };
}
/** Reads literals; never evaluates provider JavaScript. */
export function parseOfficialCards(html) {
  const doc = parseDocument(html, { decodeEntities: true }),
    cards = new Map(),
    categories = ["pke", "gds", "tool", "tech", "sup", "sta", "ene", "ajs"];
  for (const key of categories) {
    const node = find(
      doc,
      (n) => n.name === "input" && n.attribs?.id === "deck_" + key,
    );
    if (!node) throw Error("cards_structure_unknown");
    const value = node.attribs.value ?? "";
    if (!value) continue;
    for (const entry of value.split("-")) {
      const m = entry.match(/^(\d{1,8})_(\d{1,2})_\d+$/);
      if (!m) throw Error("cards_structure_unknown");
      cards.set(m[1], (cards.get(m[1]) ?? 0) + Number(m[2]));
    }
  }
  if ([...cards.values()].reduce((a, b) => a + b, 0) !== 60)
    throw Error("cards_not_sixty");
  const names = new Map();
  for (const m of html.matchAll(
    /PCGDECK\.searchItemNameAlt\[(\d{1,8})\]\s*=\s*'((?:\\.|[^'\\\r\n])*)'\s*;/g,
  )) {
    const value = m[2]
      .replace(/\\u([a-f0-9]{4})/gi, (_, h) =>
        String.fromCharCode(parseInt(h, 16)),
      )
      .replace(/\\(['\\])/g, "$1");
    if (value.includes("\\") || [...value].some((c) => c.charCodeAt(0) < 32))
      continue;
    names.set(m[1], value);
  }
  return [...cards].map(([cardId, count]) => {
    const name = names.get(cardId);
    if (!name || name.length > 120) throw Error("card_name_missing");
    return { cardId, name, count };
  });
}
