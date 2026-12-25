import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import process from "node:process";

test("production CLI refuses unsafe source/CI states before building or deploying", () => {
  const dir = mkdtempSync(join(tmpdir(), "pokeca-deploy-guard-"));
  try {
    const bin = join(dir, "bin");
    mkdirSync(bin);
    const command = `#!${process.execPath}
const name=process.argv[1].split('/').pop(),args=process.argv.slice(2),mode=process.env.GUARD_CASE;
if(name==='npx') { console.error('DEPLOY MUST NOT RUN'); process.exit(99); }
if(name==='git') {
const key=args.join(' ');
const values={'remote get-url origin':mode==='origin'?'https://example.invalid/repo.git':'https://github.com/yoshin04/pokeca-note.git','rev-parse --show-toplevel':process.cwd(),'branch --show-current':mode==='branch'?'feature':'main','status --porcelain --untracked-files=all':mode==='dirty'?'?? private.txt':'','fetch origin main':'','rev-parse HEAD':'a'.repeat(40),'rev-parse origin/main':(mode==='head'?'b':'a').repeat(40)};
process.stdout.write(values[key]??'');
} else if(name==='gh') {
const jobs=['Typecheck, lint, unit, build','Isolated DB, RLS and Storage'].map(name=>({name,conclusion:mode==='job'?'failure':'success'}));
process.stdout.write(JSON.stringify(args[1].includes('/jobs?')?{jobs}:{workflow_runs:mode==='missing'?[]:[{id:1,head_sha:(mode==='ci-head'?'b':'a').repeat(40),status:mode==='pending'?'in_progress':'completed',conclusion:mode==='failed'?'failure':'success',html_url:'https://example.invalid/ci'}]}));
}
`;
    for (const name of ["git", "gh", "npx"])
      writeFileSync(join(bin, name), command, { mode: 0o755 });
    for (const mode of [
      "origin",
      "branch",
      "dirty",
      "head",
      "missing",
      "ci-head",
      "pending",
      "failed",
      "job",
    ]) {
      const result = spawnSync(
        process.execPath,
        [resolve("scripts/deploy-pages.mjs")],
        {
          cwd: dir,
          env: {
            ...process.env,
            PATH: `${bin}:${process.env.PATH}`,
            GUARD_CASE: mode,
          },
          encoding: "utf8",
        },
      );
      assert.equal(result.status, 1, mode);
      assert(!result.stderr.includes("DEPLOY MUST NOT RUN"), mode);
      assert(
        !result.stderr.includes("check-public-files"),
        `${mode}: must fail before build`,
      );
    }
    assert(
      readFileSync("scripts/deploy-pages.mjs", "utf8").includes(
        '"--commit-dirty=false"',
      ),
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
