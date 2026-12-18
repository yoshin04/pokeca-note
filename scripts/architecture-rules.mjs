import path from "node:path";
const allowed = {
  domain: ["domain"],
  application: ["domain", "application"],
  infrastructure: ["domain", "application", "infrastructure"],
  presentation: ["domain", "application", "presentation", "shared"],
  shared: ["shared"],
  app: [
    "domain",
    "application",
    "infrastructure",
    "presentation",
    "shared",
    "app",
  ],
};
export default {
  meta: { type: "problem", schema: [] },
  create(context) {
    const filename = context.filename.replaceAll("\\", "/");
    const layer = filename.match(/\/src\/([^/]+)\//)?.[1];
    if (!allowed[layer] || filename.endsWith(".test.ts")) return {};
    const check = (node, source) => {
      if (typeof source !== "string") return;
      if (source.startsWith(".")) {
        const target = path
          .resolve(path.dirname(filename), source)
          .replaceAll("\\", "/")
          .match(/\/src\/([^/]+)\//)?.[1];
        if (!target || !allowed[layer].includes(target))
          context.report({
            node,
            message: `${layer} cannot depend on ${target ?? source}`,
          });
      } else if (
        layer === "domain" ||
        layer === "application" ||
        ((layer === "presentation" || layer === "shared") &&
          source.includes("supabase"))
      ) {
        context.report({
          node,
          message: `${layer} cannot depend on external package ${source}`,
        });
      }
    };
    return {
      ImportDeclaration(n) {
        check(n, n.source.value);
      },
      ExportNamedDeclaration(n) {
        if (n.source) check(n, n.source.value);
      },
      ExportAllDeclaration(n) {
        check(n, n.source.value);
      },
      ImportExpression(n) {
        check(n, n.source.value);
      },
      JSXElement(n) {
        if (layer === "domain" || layer === "application")
          context.report({ node: n, message: "Inner layers cannot render UI" });
      },
      Literal(n) {
        if (
          layer === "domain" &&
          typeof n.value === "string" &&
          (/^https?:\/\//.test(n.value) ||
            /^#[0-9a-f]{3,8}$/i.test(n.value) ||
            [
              "paragraph",
              "heading",
              "bulletList",
              "orderedList",
              "textStyle",
              "BEGIN:VCALENDAR",
            ].includes(n.value))
        )
          context.report({
            node: n,
            message:
              "Move editor, visual or serialization representation outside domain",
          });
      },
      NewExpression(n) {
        if (layer === "domain" && n.callee.name === "Error")
          context.report({
            node: n,
            message:
              "Domain errors need stable codes; presentation owns user-facing wording",
          });
      },
      Identifier(n) {
        if (
          layer === "domain" &&
          [
            "window",
            "document",
            "HTMLElement",
            "RichTextNode",
            "JSONContent",
            "StoredRecord",
            "Row",
          ].includes(n.name)
        )
          context.report({
            node: n,
            message: "Domain must not contain browser/editor representation",
          });
        if (
          ["presentation", "shared", "domain", "application"].includes(layer) &&
          ["localStorage", "sessionStorage"].includes(n.name)
        )
          context.report({
            node: n,
            message: `${layer} must use a storage/auth port`,
          });
      },
    };
  },
};
