import { describe, it, expect } from "vitest";
import { demoCollection } from "./demoCollection";
import type { StoredRecord } from "../../application/records/stored-record";
import type { Event } from "../../domain/metagame/metagame";
describe("collection demo semantic identity", () => {
  function setup() {
    const state: Record<string, StoredRecord[]> = {
      profiles: [{ id: "demo", role: "admin", status: "active" }],
      metagame_events: [],
      metagame_imports: [],
      collection_runs: [],
      collection_candidates: [],
    };
    let n = 0;
    const call = (action: string, args: Record<string, unknown>) =>
      demoCollection(action, args, state, () => `fixture-${++n}`);
    const fetch = (request: string) =>
      call("enqueue", {
        request,
        url: "https://pokekameshi.com/cityleague20261227/",
      });
    fetch("first");
    const c = state.collection_candidates[0];
    call("confirm", { run: c.run_id, candidates: [c.id], request: "register" });
    return { state, call, fetch };
  }
  it("recognizes a just-normalized import on repeat fetch, without another registration", () => {
    const { state, fetch } = setup();
    fetch("second");
    expect(state.collection_candidates[0].status).toBe("duplicate");
    expect(state.collection_candidates[0].duplicates).toBe(16);
    expect(state.collection_candidates[1].status).toBe("ready");
    expect(state.metagame_events).toHaveLength(1);
    expect(state.metagame_imports).toHaveLength(1);
  });
  it("preserves an existing provenance superset as unchanged", () => {
    const { state, fetch } = setup();
    (state.metagame_events[0].data as Event).results[0].sources.push({
      url: "https://example.invalid/extra",
      rawClassification: "架空追加出典",
    });
    fetch("second");
    expect(state.collection_candidates[0].status).toBe("duplicate");
  });
  it("distinguishes missing-card supplementation from a conflicting correction", () => {
    const { state, call, fetch } = setup();
    (state.metagame_events[0].data as Event).results[0].cards = null;
    fetch("second");
    let c = state.collection_candidates[0];
    expect(c.status).toBe("ready");
    call("confirm", {
      run: c.run_id,
      candidates: [c.id],
      request: "supplement",
    });
    expect(c.status).toBe("supplemented");
    (state.metagame_events[0].data as Event).results[0].family = "別分類";
    fetch("third");
    c = state.collection_candidates[0];
    expect(c.status).toBe("conflict");
    expect(c.issues).toEqual(["existing_conflict"]);
  });
});
