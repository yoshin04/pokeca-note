import { test } from "node:test";
import assert from "node:assert/strict";
import { ESLint } from "eslint";
test("production lint rejects SDK, reversed dependencies and direct UI storage", async () => {
  const lint = new ESLint();
  for (const [file, code] of [
    [
      "src/domain/probe.ts",
      'import React from "react"; export const value=React;',
    ],
    ["src/application/probe.ts", 'export * from "../infrastructure/auth";'],
    [
      "src/presentation/probe.ts",
      'export const value=localStorage.getItem("x");',
    ],
    ["src/shared/probe.ts", 'export * from "../domain/domain";'],
  ]) {
    const [r] = await lint.lintText(code, { filePath: file });
    assert(
      r.messages.some((m) => m.ruleId === "architecture/boundaries"),
      file,
    );
  }
  const [allowed] = await lint.lintText(
    'export type {Repository} from "../application/ports";',
    { filePath: "src/infrastructure/probe.ts" },
  );
  assert(!allowed.messages.some((m) => m.ruleId === "architecture/boundaries"));
});

test("semantic domain guard catches editor structure without framework imports but permits business format names", async () => {
  const lint = new ESLint();
  const [bad] = await lint.lintText(
    'export const value={type:"heading",attrs:{level:2},content:[]};',
    { filePath: "src/domain/probe.ts" },
  );
  assert(bad.messages.some((m) => m.ruleId === "architecture/boundaries"));
  const [good] = await lint.lintText(
    'export const formats=["スタンダード","エクストラ"];',
    { filePath: "src/domain/probe.ts" },
  );
  assert(!good.messages.some((m) => m.ruleId === "architecture/boundaries"));
});
