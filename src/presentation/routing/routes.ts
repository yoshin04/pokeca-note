export const pageLabels: Record<string, string> = {
  notifications: "お知らせ",
  studies: "座学ライブラリ",
  "my-studies": "自分の座学",
  "study-detail": "座学詳細",
  "study-edit": "編集",
  "deck-types": "デッキ種類",
  "deck-new": "デッキ登録",
  "deck-edit": "デッキ編集",
  practices: "練習",
  "practice-new": "練習登録",
  "practice-edit": "練習編集",
  "practice-detail": "練習詳細",
  environments: "環境",
  members: "メンバー",
};
export const pageLabel = (page: string) => pageLabels[page] ?? "座学ライブラリ";
const legacy: Record<string, string> = {
  座学ライブラリ: "studies",
  自分の座学: "my-studies",
  座学詳細: "study-detail",
  編集: "study-edit",
  デッキ: "deck-types",
  デッキ登録: "deck-new",
  デッキ編集: "deck-edit",
  練習: "practices",
  練習登録: "practice-new",
  練習編集: "practice-edit",
  練習詳細: "practice-detail",
  環境: "environments",
  メンバー: "members",
};
export type Route = { page: string; id: string; practiceId?: string };
const home: Route = { page: "studies", id: "" };
const validId = (id: string) =>
  /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(id) && id !== "new";
export function routeHash(page: string, id = "", practiceId = ""): string {
  if (page === "study-detail" && practiceId)
    return validId(id) && validId(practiceId)
      ? `#/practices/${practiceId}/studies/${id}`
      : "#/studies";
  if (["study-detail", "study-edit"].includes(page)) {
    if (id === "new" && page === "study-edit") return "#/studies/new";
    if (!validId(id)) return "#/studies";
    return `#/studies/${id}${page === "study-edit" ? "/edit" : ""}`;
  }
  if (page === "deck-new") return "#/deck-types/new";
  if (page === "deck-edit")
    return validId(id) ? `#/deck-types/${id}/edit` : "#/deck-types";
  if (page === "practice-new") return "#/practices/new";
  if (["practice-edit", "practice-detail"].includes(page))
    return validId(id)
      ? `#/practices/${id}${page === "practice-edit" ? "/edit" : ""}`
      : "#/practices";
  return (
    (
      {
        notifications: "#/notifications",
        studies: "#/studies",
        "my-studies": "#/my-studies",
        "deck-types": "#/deck-types",
        practices: "#/practices",
        environments: "#/admin/environments",
        members: "#/admin/members",
      } as Record<string, string>
    )[page] ?? "#/studies"
  );
}
export function parseRoute(hash: string): Route {
  try {
    if (!hash || hash === "#" || hash === "#/") return { ...home };
    if (!hash.startsWith("#/") || hash.includes("?")) return { ...home };
    const parts = hash.slice(2).split("/").map(decodeURIComponent);
    if (
      parts.some((p) => p.includes("/") || p.includes("?") || p.includes("#"))
    )
      return { ...home };
    const [base, id = "", action = ""] = parts;
    if (
      base === "practices" &&
      parts.length === 4 &&
      action === "studies" &&
      validId(id) &&
      validId(parts[3])
    )
      return { page: "study-detail", id: parts[3], practiceId: id };
    if (legacy[base]) {
      if (parts.length > 2) return { ...home };
      const r = { page: legacy[base], id };
      return parseRoute(routeHash(r.page, r.id));
    }
    if (parts.at(-1) === "") parts.pop();
    if (parts.length === 1) {
      if (
        [
          "notifications",
          "studies",
          "my-studies",
          "deck-types",
          "practices",
        ].includes(base)
      )
        return { page: base, id: "" };
      if (base === "admin") return { page: "environments", id: "" };
    }
    if (
      base === "admin" &&
      parts.length === 2 &&
      ["environments", "members"].includes(id)
    )
      return { page: id, id: "" };
    if (["studies", "deck-types", "practices"].includes(base)) {
      if (parts.length === 2 && id === "new")
        return {
          page:
            base === "studies"
              ? "study-edit"
              : base === "deck-types"
                ? "deck-new"
                : "practice-new",
          id: "new",
        };
      if (
        validId(id) &&
        ((parts.length === 2 && base !== "deck-types") ||
          (parts.length === 3 && action === "edit"))
      )
        return {
          page:
            base === "studies"
              ? action === "edit"
                ? "study-edit"
                : "study-detail"
              : base === "deck-types"
                ? "deck-edit"
                : action === "edit"
                  ? "practice-edit"
                  : "practice-detail",
          id,
        };
    }
  } catch {
    /* Malformed percent encoding is never executed or passed to a repository. */
  }
  return { ...home };
}
