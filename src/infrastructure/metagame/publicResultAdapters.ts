/** Offline inspection only: never fetches, schedules, or imports an article body. */
export type ResultLinkReceipt = {
  eventId: string;
  results: { position: number; key: string; deckId: string }[];
};
export function inspectTop16Links(
  html: string,
  sourceURL: string,
  eventIds: string[],
): ResultLinkReceipt[] {
  const source = new URL(sourceURL);
  if (
    source.protocol !== "https:" ||
    !["pokecabook.com", "pokekameshi.com"].includes(source.hostname) ||
    source.username ||
    source.password
  )
    throw Error("Unsupported source");
  if (
    html.length > 3_000_000 ||
    !eventIds.length ||
    eventIds.length > 4 ||
    new Set(eventIds).size !== eventIds.length ||
    eventIds.some((id) => !/^\d{4,20}$/.test(id))
  )
    throw Error("Bounded manual inspection only");
  const inert = html
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "");
  const anchors = [
    ...inert.matchAll(
      /https:\/\/players\.pokemon-card\.com\/event\/detail\/(\d+)\/result/g,
    ),
  ];
  return eventIds.map((eventId) => {
    const matches = anchors
      .map((a, i) => ({ a, i }))
      .filter(({ a }) => a[1] === eventId);
    if (matches.length !== 1)
      throw Error("Official event boundary missing or ambiguous");
    const { a, i } = matches[0];
    const segment = inert.slice(
      a.index! + a[0].length,
      anchors[i + 1]?.index ?? inert.length,
    );
    const ids = [
      ...segment.matchAll(
        /https:\/\/www\.pokemon-card\.com\/deck\/(?:confirm|deckView|result)\.html\/deckID\/([A-Za-z0-9-]+)/g,
      ),
    ].map((m) => m[1]);
    if (ids.length !== 16 || new Set(ids).size !== 16)
      throw Error(
        "Expected16 unique official deck links; inspect changed markup manually",
      );
    return {
      eventId,
      results: ids.map((deckId, index) => ({
        position: index + 1,
        key: `top16-${String(index + 1).padStart(2, "0")}`,
        deckId,
      })),
    };
  });
}
