import js from "@eslint/js";
import ts from "typescript-eslint";
import architecture from "./scripts/architecture-rules.mjs";
export default ts.config(
  { ignores: ["dist", "dist-demo", ".publish/**", ".cloud-work/**", ".refactor-work/**"] },
  js.configs.recommended,
  ...ts.configs.recommended,
  {
    files: ["src/**/*.{ts,tsx}"],
    plugins: { architecture: { rules: { boundaries: architecture } } },
    rules: { "architecture/boundaries": "error" },
  },
);
