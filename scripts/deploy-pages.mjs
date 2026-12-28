import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import process from "node:process";
import console from "node:console";
const run = (command, args) =>
  execFileSync(command, args, { encoding: "utf8" }).trim();
const git = (...args) => run("git", args);
function productionHead() {
  if (
    git("remote", "get-url", "origin") !==
    "https://github.com/yoshin04/pokeca-note.git"
  )
    throw Error("Unexpected origin");
  if (
    realpathSync(git("rev-parse", "--show-toplevel")) !==
    realpathSync(process.cwd())
  )
    throw Error("Run from the public repository root");
  if (
    git("branch", "--show-current") !== "main" ||
    git("status", "--porcelain", "--untracked-files=all")
  )
    throw Error("Production requires clean main (including untracked files)");
  git("fetch", "origin", "main");
  const head = git("rev-parse", "HEAD");
  if (head !== git("rev-parse", "origin/main"))
    throw Error("HEAD must equal origin/main");
  const runs = JSON.parse(
    run("gh", [
      "api",
      `repos/yoshin04/pokeca-note/actions/workflows/ci.yml/runs?branch=main&event=push&head_sha=${head}&per_page=10`,
    ]),
  );
  const latest = runs.workflow_runs[0];
  if (
    !latest ||
    latest.head_sha !== head ||
    latest.status !== "completed" ||
    latest.conclusion !== "success"
  )
    throw Error("Latest main push CI must succeed for this exact SHA");
  const jobs = JSON.parse(
    run("gh", [
      "api",
      `repos/yoshin04/pokeca-note/actions/runs/${latest.id}/jobs?per_page=100`,
    ]),
  );
  for (const name of [
    "Typecheck, lint, unit, build",
    "Isolated DB, RLS and Storage",
  ])
    if (
      !jobs.jobs.some(
        (job) => job.name === name && job.conclusion === "success",
      )
    )
      throw Error(`Missing successful CI job: ${name}`);
  console.log(
    `Production guard: main=${head}, CI=${latest.html_url}, both jobs successful, clean public repository`,
  );
  return head;
}
try {
  if (process.argv.length !== 2) throw Error("No deploy overrides accepted");
  const head = productionHead();
  execFileSync(process.execPath, ["scripts/check-public-files.mjs"], {
    stdio: "inherit",
  });
  execFileSync(process.execPath, ["scripts/build-pages.mjs"], {
    stdio: "inherit",
  });
  execFileSync(process.execPath, ["scripts/build-collection.mjs"], {
    stdio: "inherit",
  });
  if (productionHead() !== head) throw Error("Main changed during build");
  execFileSync(
    "npx",
    [
      "wrangler@4.176.0",
      "pages",
      "deploy",
      "dist",
      "--project-name",
      "pokeca-note",
      "--branch",
      "main",
      "--commit-hash",
      head,
      "--commit-dirty=false",
    ],
    { stdio: "inherit" },
  );
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
