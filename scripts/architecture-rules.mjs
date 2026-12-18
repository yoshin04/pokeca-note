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
      Identifier(n) {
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
