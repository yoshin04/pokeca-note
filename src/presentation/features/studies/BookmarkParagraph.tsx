import Paragraph from "@tiptap/extension-paragraph";
import { bookmarkCardDOM } from "../../../shared/ui/BookmarkCard";
import { bookmarkURL } from "./bookmarkURL";
/** Rendering only: paragraph JSON, text, marks and editor positions stay intact. */
export const BookmarkParagraph = Paragraph.extend({
  addNodeView() {
    return ({ node }) => {
      const onlyText = Array.from({ length: node.childCount }, (_, i) =>
        node.child(i),
      ).every((child) => child.isText);
      const url = onlyText ? bookmarkURL(node.textContent) : null;
      if (url)
        return {
          ...bookmarkCardDOM(url.href, url.domain),
          update: (next: typeof node) => node.eq(next),
        };
      const dom = document.createElement("p");
      return {
        dom,
        contentDOM: dom,
        update: (next: typeof node) => node.eq(next),
      };
    };
  },
});
