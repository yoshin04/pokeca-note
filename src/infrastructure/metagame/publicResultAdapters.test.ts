import { it, expect } from "vitest";
import { inspectTop16Links } from "./publicResultAdapters";
const links = Array.from(
  { length: 16 },
  (_, i) =>
    `<a href="https://www.pokemon-card.com/deck/confirm.html/deckID/fictional-${i}">not copied</a>`,
).join("");
const html = `<a href="https://www.pokemon-card.com/deck/confirm.html/deckID/introduction">article introduction</a><a href="https://players.pokemon-card.com/event/detail/1170207/result">event</a>${links}<a href="https://players.pokemon-card.com/event/detail/1170203/result">event</a>${links}`;
it("inspects only bounded official result sections without article introductions or bodies", () => {
  const a = inspectTop16Links(html, "https://pokecabook.com/archives/example", [
    "1170207",
    "1170203",
  ]);
  const b = inspectTop16Links(html, "https://pokekameshi.com/example", [
    "1170207",
    "1170203",
  ]);
  expect(a).toEqual(b);
  expect(a[0].results).toHaveLength(16);
  expect(JSON.stringify(a)).not.toContain("article introduction");
  expect(a[0].results[0]).toEqual({
    position: 1,
    key: "top16-01",
    deckId: "fictional-0",
  });
});
it("fails closed on changed ordering boundaries, missing/extra deck links and unsupported sources", () => {
  expect(() =>
    inspectTop16Links(html + links, "https://pokecabook.com/example", [
      "1170203",
    ]),
  ).toThrow();
  expect(() =>
    inspectTop16Links(html, "https://untrusted.example", ["1170207"]),
  ).toThrow();
  expect(() =>
    inspectTop16Links(html, "https://pokecabook.com/example", ["9999999"]),
  ).toThrow();
  expect(() =>
    inspectTop16Links(
      html.replace("fictional-15", "fictional-14"),
      "https://pokecabook.com/example",
      ["1170207"],
    ),
  ).toThrow();
});
