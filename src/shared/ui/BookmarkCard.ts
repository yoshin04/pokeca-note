/** Native DOM is required for the editor's contentDOM; all labels remain plain text. */
export function bookmarkCardDOM(href: string, domain: string) {
  const dom = document.createElement("div");
  dom.className = "bookmark-card";
  const header = document.createElement("div");
  header.className = "bookmark-heading";
  header.contentEditable = "false";
  const title = document.createElement("strong");
  title.textContent = domain;
  const link = document.createElement("a");
  link.href = href;
  link.textContent = "開く ↗";
  link.setAttribute("aria-label", `${domain}を開く`);
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.referrerPolicy = "no-referrer";
  header.append(title, link);
  const contentDOM = document.createElement("p");
  contentDOM.className = "bookmark-url";
  dom.append(header, contentDOM);
  return { dom, contentDOM };
}
