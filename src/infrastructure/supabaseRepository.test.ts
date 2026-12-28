import { expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseRepository } from "./supabaseRepository";
it("refuses document writes against a backend without the publication schema", async () => {
  const limit = vi
    .fn()
    .mockResolvedValue({ data: null, error: { code: "42703" } });
  const rpc = vi.fn();
  const db = { from: vi.fn(() => ({ select: vi.fn(() => ({ limit })) })), rpc };
  const repository = createSupabaseRepository(db as unknown as SupabaseClient);
  await expect(
    repository.save("documents", { id: "draft-id" }),
  ).rejects.toThrow("下書き機能のDB準備が完了していません");
  expect(rpc).not.toHaveBeenCalled();
});
it("can retry once the schema is available and retains the explicit publication request", async () => {
  const limit = vi
    .fn()
    .mockResolvedValueOnce({ data: null, error: { code: "42703" } })
    .mockResolvedValue({ data: [], error: null });
  const row = {
    id: "draft-id",
    publication_intent: "publish",
    publication_practice: "round-a",
    request_id: "stable-request",
  };
  const rpc = vi.fn().mockResolvedValue({ data: row, error: null });
  const db = { from: vi.fn(() => ({ select: vi.fn(() => ({ limit })) })), rpc };
  const repository = createSupabaseRepository(db as unknown as SupabaseClient);
  await expect(repository.save("documents", row)).rejects.toThrow("DB準備");
  await expect(repository.save("documents", row)).resolves.toEqual(row);
  expect(rpc).toHaveBeenCalledWith("create_document_once", {
    target: row.id,
    payload: row,
  });
});
it("preserves network or authorization failures instead of calling them missing schema", async () => {
  const error = { code: "42501", message: "permission denied" };
  const db = {
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        limit: vi.fn().mockResolvedValue({ data: null, error }),
      })),
    })),
    rpc: vi.fn(),
  };
  const repository = createSupabaseRepository(db as unknown as SupabaseClient);
  await expect(repository.save("documents", { id: "draft-id" })).rejects.toBe(
    error,
  );
  expect(db.rpc).not.toHaveBeenCalled();
});
