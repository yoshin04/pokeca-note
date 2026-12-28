export const sources = {
  book: { host: "pokecabook.com", feed: "https://pokecabook.com/feed" },
  meshi: { host: "pokekameshi.com", feed: "https://pokekameshi.com/feed/" },
};
export function sourceURL(input, purpose = "article") {
  if (
    typeof input !== "string" ||
    input.length > 250 ||
    /[\\\s]/.test(input) ||
    [...input].some((c) => c.charCodeAt(0) < 32)
  )
    throw Error("unsupported_url");
  let u;
  try {
    u = new globalThis.URL(input);
  } catch {
    throw Error("unsupported_url");
  }
  if (
    u.protocol !== "https:" ||
    u.port ||
    u.username ||
    u.password ||
    u.search ||
    u.hash ||
    input.includes("%") ||
    u.href !== input
  )
    throw Error("unsupported_url");
  if (purpose === "cards" || purpose === "official-robots") {
    if (
      u.hostname !== "www.pokemon-card.com" ||
      !(purpose === "cards"
        ? /^\/deck\/confirm[.]html\/deckID\/[A-Za-z0-9-]{1,50}\/?$/.test(
            u.pathname,
          )
        : u.pathname === "/robots.txt")
    )
      throw Error("unsupported_url");
    return { url: u.href, source: "official" };
  }
  const source = Object.entries(sources).find(
    ([, s]) => s.host === u.hostname,
  )?.[0];
  const pathOK =
    purpose === "robots"
      ? u.pathname === "/robots.txt"
      : purpose === "feed"
        ? u.href === sources[source]?.feed ||
          (source === "book" && u.pathname === "/feed/")
        : source === "book"
          ? /^\/archives\/\d{1,12}(?:\/[1-8])?\/?$/.test(u.pathname)
          : /^\/cityleague\d{8}(?:\/[1-8])?\/$/.test(u.pathname);
  if (!source || !pathOK) throw Error("unsupported_url");
  return { url: u.href, source };
}
export function robotsAllows(body, path) {
  if (body.length > 64000) throw Error("robots_too_large");
  const groups = [];
  let group = { agents: [], rules: [] };
  for (const raw of body.split(/\r?\n/)) {
    const line = raw.split("#")[0].trim(),
      at = line.indexOf(":");
    if (at < 0) continue;
    const key = line.slice(0, at).trim().toLowerCase(),
      value = line.slice(at + 1).trim();
    if (key === "user-agent") {
      if (group.rules.length) {
        groups.push(group);
        group = { agents: [], rules: [] };
      }
      group.agents.push(value.toLowerCase());
    } else if (["allow", "disallow"].includes(key) && value) {
      if (value.length > 256) throw Error("unsupported_robots");
      group.rules.push({ allow: key === "allow", path: value });
    }
  }
  groups.push(group);
  const specificity = (g) =>
    Math.max(
      -1,
      ...g.agents.map((a) =>
        a === "*" ? 0 : "pokeca-note".startsWith(a) ? a.length : -1,
      ),
    );
  const best = Math.max(...groups.map(specificity));
  const matches = (input) => {
    const end = input.endsWith("$");
    const pattern =
      (end ? input.slice(0, -1) : input) + "*".repeat(end ? 0 : 1);
    let i = 0,
      j = 0,
      star = -1,
      match = 0;
    while (i < path.length) {
      if (pattern[j] === path[i]) {
        i++;
        j++;
      } else if (pattern[j] === "*") {
        star = j++;
        match = i;
      } else if (star >= 0) {
        j = star + 1;
        i = ++match;
      } else return false;
    }
    while (pattern[j] === "*") j++;
    return j === pattern.length;
  };
  const rules = groups
    .filter((g) => specificity(g) === best)
    .flatMap((g) => g.rules)
    .filter((r) => matches(r.path));
  rules.sort(
    (a, b) =>
      b.path.length - a.path.length || Number(b.allow) - Number(a.allow),
  );
  return rules[0]?.allow ?? true;
}
