import { describe, expect, it, vi } from "vitest";
import type { ImageStore, Repository } from "./ports";
import { createStudyUseCases } from "./studies";
function fixture() {
  const repository: Repository = {
    list: vi.fn(async () => []),
    save: vi.fn(async (_table, row) => ({ ...row, id: "study", revision: 2 })),
    remove: vi.fn(async () => {}),
    rpc: vi.fn(async () => undefined),
    localId: () => "copy",
  };
  const images: ImageStore = {
    copy: vi.fn(async () => {}),
    remove: vi.fn(async () => {}),
    signedURL: vi.fn(async (p) => p),
    uploadStudy: vi.fn(async () => ""),
    removeStudyImages: vi.fn(async () => {}),
  };
  return {
    repository,
    images,
    useCases: createStudyUseCases(repository, images, false),
  };
}
describe("study application boundary", () => {
  it("keeps existing captured construction when source changes; does not fetch private source", async () => {
    const { repository, useCases } = fixture();
    const captured = { id: "deck", memo: "original" };
    const result = await useCases.saveStudy(
      { metadata: { deck: "deck" } },
      {
        id: "study",
        revision: 1,
        metadata: { deck: "deck", deckSnapshot: captured },
      },
    );
    expect(result.metadata).toEqual({ deck: "deck", deckSnapshot: captured });
    expect(repository.list).not.toHaveBeenCalled();
  });
  it("does not publish a snapshot when an attachment copy fails and cancels preparation", async () => {
    const { repository, images, useCases } = fixture();
    vi.mocked(repository.rpc).mockResolvedValueOnce({
      id: "snapshot",
      files: [{ bucket: "study-images", src: "private/a", dest: "snapshot/a" }],
    });
    vi.mocked(images.copy).mockRejectedValueOnce(Error("copy failed"));
    await expect(
      useCases.shareSnapshot({ id: "source", revision: 7 }, null),
    ).rejects.toThrow("copy failed");
    expect(repository.rpc).toHaveBeenCalledWith("begin_snapshot", {
      source: "source",
      target: null,
      expected_revision: 7,
    });
    expect(repository.rpc).not.toHaveBeenCalledWith(
      "finish_snapshot",
      expect.anything(),
    );
    expect(images.remove).toHaveBeenCalledWith("study-images", ["snapshot/a"]);
    expect(repository.rpc).toHaveBeenCalledWith("cancel_snapshot", {
      target: "snapshot",
    });
  });
  it("reports recoverable unpublished preparation if cleanup fails", async () => {
    const { repository, images, useCases } = fixture();
    vi.mocked(repository.rpc).mockResolvedValueOnce({
      id: "snapshot",
      files: [{ bucket: "study-images", src: "private/a", dest: "snapshot/a" }],
    });
    vi.mocked(images.copy).mockRejectedValueOnce(Error("copy failed"));
    vi.mocked(images.remove).mockRejectedValueOnce(Error("cleanup failed"));
    await expect(
      useCases.shareSnapshot({ id: "source" }, null),
    ).rejects.toThrow("未完了の共有");
    expect(repository.rpc).not.toHaveBeenCalledWith(
      "finish_snapshot",
      expect.anything(),
    );
  });
});

describe("explicit study creation", () => {
  it("creates only a private empty base before uploads and preserves the stable ID", async () => {
    const { repository, images, useCases } = fixture();
    images.prepareBody = vi.fn(async (_id, body) => {
      expect(repository.save).toHaveBeenCalledTimes(1);
      return { stored: body };
    });
    await useCases.saveStudy({
      id: "stable-create",
      title: "fixture",
      scope: "core",
      plain: "draft",
      body: { image: "local" },
      metadata: { deckTypeVersion: 1 },
    });
    expect(repository.save).toHaveBeenNthCalledWith(
      1,
      "documents",
      expect.objectContaining({
        id: "stable-create",
        scope: "private",
        plain: "",
        metadata: {},
        body: { type: "doc", content: [{ type: "paragraph" }] },
      }),
    );
    expect(repository.save).toHaveBeenNthCalledWith(
      2,
      "documents",
      expect.objectContaining({
        id: "study",
        scope: "core",
        body: { stored: { image: "local" } },
      }),
    );
  });
  it("never saves requested shared content if preparing an image fails", async () => {
    const { repository, images, useCases } = fixture();
    images.prepareBody = vi.fn(async () => {
      throw Error("upload failed");
    });
    await expect(
      useCases.saveStudy({
        id: "stable-create",
        scope: "core",
        body: {},
        metadata: { deckTypeVersion: 1 },
      }),
    ).rejects.toThrow("upload failed");
    expect(repository.save).toHaveBeenCalledTimes(1);
    expect(repository.save).toHaveBeenCalledWith(
      "documents",
      expect.objectContaining({
        id: "stable-create",
        scope: "private",
        plain: "",
      }),
    );
    expect(images.remove).not.toHaveBeenCalled();
  });
});

describe("reference sharing and deletion", () => {
  it("shares just the original ID and does not create or copy attachments", async () => {
    const { repository, images, useCases } = fixture();
    vi.mocked(repository.rpc).mockResolvedValue("original");
    expect(
      await useCases.shareSnapshot({ id: "original", revision: 4 }, "practice"),
    ).toBe("original");
    expect(repository.rpc).toHaveBeenCalledExactlyOnceWith(
      "share_study_reference",
      { source: "original", target: "practice", expected_revision: 4 },
    );
    expect(repository.save).not.toHaveBeenCalled();
    expect(images.copy).not.toHaveBeenCalled();
  });
  it("does not touch images when DB deletion fails", async () => {
    const { repository, images, useCases } = fixture();
    vi.mocked(repository.rpc).mockRejectedValue(Error("conflict"));
    await expect(
      useCases.deleteStudy({ id: "original", revision: 4 }),
    ).rejects.toThrow("conflict");
    expect(images.removeStudyImages).not.toHaveBeenCalled();
  });
  it("commits DB first and reports durable pending cleanup if Storage fails", async () => {
    const { repository, images, useCases } = fixture();
    vi.mocked(images.removeStudyImages).mockImplementation(async () => {
      expect(repository.rpc).toHaveBeenCalledExactlyOnceWith("delete_study", {
        target: "original",
        expected_revision: 4,
        expected_practices: [],
      });
      throw Error("offline");
    });
    expect(await useCases.deleteStudy({ id: "original", revision: 4 })).toEqual(
      { cleanupPending: true },
    );
    expect(repository.rpc).not.toHaveBeenCalledWith(
      "finish_study_deletion",
      expect.anything(),
    );
  });
});
