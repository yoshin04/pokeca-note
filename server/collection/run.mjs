import process from "node:process";
import console from "node:console";
import { pathToFileURL } from "node:url";
import { boundedFetch } from "./safe-fetch.mjs";
import { collect } from "./engine.mjs";
export async function runCollector(
  env = process.env,
  { fetchPage = boundedFetch, rpcFetch = globalThis.fetch, now, pause } = {},
) {
  if (env.METAGAME_COLLECTION_ENABLED !== "true") return { disabled: true };
  const api = new globalThis.URL(env.COLLECTION_SUPABASE_URL);
  if (
    api.protocol !== "https:" ||
    !/^\w{20}\.supabase\.co$/.test(api.hostname) ||
    api.username ||
    api.password ||
    api.port ||
    api.pathname !== "/"
  )
    throw Error("invalid_database_target");
  if (!env.COLLECTION_SERVICE_KEY) throw Error("server_secret_missing");
  const id = env.COLLECTION_RUN_ID || null;
  if (id && !/^[a-f0-9-]{36}$/.test(id)) throw Error("invalid_run");
  async function rpc(name, body) {
    const r = await rpcFetch(api.origin + "/rest/v1/rpc/" + name, {
      method: "POST",
      redirect: "error",
      signal: globalThis.AbortSignal.timeout(10000),
      headers: {
        apikey: env.COLLECTION_SERVICE_KEY,
        Authorization: "Bearer " + env.COLLECTION_SERVICE_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    if (!r.ok) {
      const error = await r.json().catch(() => ({}));
      throw Error(
        error.code === "54000" ? "budget_exceeded" : "collector_rpc_failed",
      );
    }
    return r.status === 204 ? null : r.json();
  }
  const job = await rpc("collection_claim", {
    target: id,
    schedule_enabled: true,
  });
  if (!job) return { alreadyRunningOrFinished: true };
  let result;
  try {
    result = await collect(job, {
      fetchPage,
      ...(now === undefined ? {} : { now }),
      ...(pause ? { pause } : {}),
      consume: () =>
        rpc("collection_consume", { target: job.id, token: job.lease }),
      disabledSources: (env.COLLECTION_DISABLED_SOURCES || "")
        .split(",")
        .filter(Boolean),
    });
  } catch {
    result = {
      records: [],
      pages: [],
      failures: [{ reason: "collector_failed" }],
    };
  }
  return rpc("collection_store", {
    target: job.id,
    token: job.lease,
    records: result.records,
    pages: result.pages,
    failures: result.failures,
  });
}
export async function runScheduledCollector(
  env = process.env,
  dependencies = {},
) {
  const summaries = [];
  // One daily discovery, then at most five pending manual/retry reservations.
  // Both transport and SQL keep the shared daily request budget authoritative.
  for (let i = 0; i < (env.COLLECTION_RUN_ID ? 1 : 6); i++) {
    const summary = await runCollector(env, dependencies);
    summaries.push(summary);
    if (summary.disabled || summary.alreadyRunningOrFinished) break;
  }
  return { runs: summaries };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  runScheduledCollector()
    .then((summary) => console.log(JSON.stringify(summary)))
    .catch(() => {
      console.error(
        "Collection failed; existing published facts retained. No credentials or provider content logged.",
      );
      process.exitCode = 1;
    });
