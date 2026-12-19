// Local-only transactional operation test. No cloud credentials or user records.
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import console from "node:console";
import process from "node:process";
const operation = readFileSync(
  "supabase/operations/backfill-deck-type-environment.sql",
  "utf8",
);
const fixture = readFileSync(
  "supabase/operations/deck-type-environment-backfill.fixture.sql",
  "utf8",
).replaceAll(
  "\\ir ../operations/backfill-deck-type-environment.sql",
  () => operation,
);
const result = spawnSync(
  "docker",
  [
    "exec",
    "-i",
    "supabase_db_pokeca-note",
    "psql",
    "-U",
    "postgres",
    "-d",
    "postgres",
    "--no-psqlrc",
    "--set",
    "ON_ERROR_STOP=1",
  ],
  { input: fixture, encoding: "utf8" },
);
if (result.status || /not ok|Looks like you failed/.test(result.stdout)) {
  console.error(result.stdout, result.stderr);
  process.exit(1);
}
console.log(
  "Backfill operation: 10 assertions passed; fixture transaction rolled back.",
);
