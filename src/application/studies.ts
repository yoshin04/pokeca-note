import type { StoredRecord } from "./records/stored-record";
import type { CopyJob, ImageStore, Repository } from "./ports";
export function createStudyUseCases(
  repository: Repository,
  images: ImageStore,
  demo: boolean,
) {
  const { list, save, rpc, localId } = repository;
  async function abortSnapshot(job: CopyJob) {
    if (demo) return;
    if (job.files.length) {
      await images.remove(
        "study-images",
        job.files.map((f) => f.dest),
      );
    }
    await rpc("cancel_snapshot", { target: job.id });
  }
  async function shareSnapshot(
    source: StoredRecord,
    target: string | null,
  ): Promise<string> {
    if (target) {
      return String(
        await rpc("share_study_reference", {
          source: source.id,
          target,
          expected_revision: source.revision,
        }),
      );
    }
    if (demo) {
      const decks = await list("decks");
      const metadata = structuredClone(source.metadata) as Record<
        string,
        unknown
      >;
      for (const key of metadata.deckTypeVersion === 1
        ? []
        : ["deck", "opponent"]) {
        const d = decks.find((d) => d.id === metadata[key]);
        if (d) metadata[key + "Snapshot"] = structuredClone(d);
      }
      if (metadata.unifiedBodyVersion === 1)
        for (const key of [
          "advantage",
          "unpleasant",
          "response",
          "deepDive",
          "summary",
          "analysis",
          "scenes",
        ])
          delete metadata[key];
      const copy = await save("documents", {
        ...structuredClone(source),
        id: undefined,
        revision: undefined,
        metadata,
        scope: target ? "practice" : "private",
        practice_id: target,
        snapshot: Boolean(target),
        published: true,
        publication_state: "draft",
        publication_intent: "draft",
      });
      return copy.id;
    }
    const job = (await rpc("begin_snapshot", {
      source: source.id,
      target,
      expected_revision: source.revision,
    })) as CopyJob;
    try {
      for (const f of job.files) {
        await images.copy(f.bucket, f.src, f.dest, "study-images");
      }
      await rpc("finish_snapshot", { target: job.id });
      return job.id;
    } catch (error) {
      try {
        await abortSnapshot(job);
      } catch {
        throw Error(
          "共有は公開されていません。準備画像の回収に失敗しました。「未完了の共有」から回収してください",
        );
      }
      throw error;
    }
  }
  // Capture selected construction contents in the study's own permission boundary.
  async function saveStudy(
    input: Record<string, unknown>,
    previous?: StoredRecord,
    refreshDecks = false,
  ) {
    const metadata = structuredClone(input.metadata) as Record<string, unknown>;
    const before = (previous?.metadata ?? {}) as Record<string, unknown>;
    let base = previous;
    if (!base?.id)
      base = await save("documents", {
        ...input,
        scope: "private",
        publication_state: "draft",
        publication_intent: "draft",
        published: false,
        request_id: undefined,
        body: { type: "doc", content: [{ type: "paragraph" }] },
        plain: "",
        metadata: {},
      });
    const copied: string[] = [];
    try {
      for (const key of metadata.deckTypeVersion === 1
        ? []
        : ["deck", "opponent"]) {
        const id = String(metadata[key] ?? "");
        if (!id) continue;
        if (!refreshDecks && before[key] === id && before[key + "Snapshot"]) {
          metadata[key + "Snapshot"] = before[key + "Snapshot"];
          continue;
        }
        const deck = (await list("decks")).find((d) => d.id === id);
        if (!deck)
          throw Error("選択した構築を取得できません。構築を選び直してください");
        const frozen = structuredClone(deck);
        delete frozen.owner;
        if (frozen.image_path && !demo) {
          const dest = `${base.id}/${localId()}`;
          await images.copy(
            "deck-images",
            String(frozen.image_path),
            dest,
            "study-images",
          );
          copied.push(dest);
          frozen.image_path = dest;
        }
        metadata[key + "Snapshot"] = frozen;
      }
      const body = images.prepareBody
        ? await images.prepareBody(base.id, input.body)
        : input.body;
      const result = await save("documents", {
        ...input,
        body,
        id: base.id,
        revision: base.revision,
        metadata,
      });
      try {
        await images.cleanupPending?.(base.id);
      } catch {
        return { ...result, attachmentCleanupPending: true };
      }
      return result;
    } catch (error) {
      if (!demo && copied.length) await images.remove("study-images", copied);
      throw error;
    }
  }

  async function deleteStudy(source: StoredRecord) {
    // Commit the DB deletion and durable cleanup receipt before touching Storage.
    await rpc("delete_study", {
      target: source.id,
      expected_revision: source.revision,
      expected_practices: source.sharedPracticeIds ?? [],
    });
    try {
      await images.removeStudyImages(source.id);
      await rpc("finish_study_deletion", { target: source.id });
    } catch {
      return { cleanupPending: true };
    }
    return { cleanupPending: false };
  }
  return { abortSnapshot, shareSnapshot, saveStudy, deleteStudy };
}
