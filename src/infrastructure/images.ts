import type { SupabaseClient } from "@supabase/supabase-js";
import type { ImageStore } from "../application/ports";
export function createImages(
  db: SupabaseClient | null,
  id: () => string,
): ImageStore {
  return {
    async prepareBody(documentId, body) {
      if (!db) return body;
      const visit = async (value: unknown): Promise<unknown> => {
        if (Array.isArray(value)) return Promise.all(value.map(visit));
        if (!value || typeof value !== "object") return value;
        const node = value as Record<string, unknown>;
        const attrs = node.attrs as Record<string, unknown> | undefined;
        if (
          node.type === "image" &&
          typeof attrs?.src === "string" &&
          attrs.src.startsWith("data:")
        ) {
          const match =
            /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(
              attrs.src,
            );
          if (!match || !/^[0-9a-f-]{36}$/.test(String(attrs.title)))
            throw Error("画像を選び直してください");
          const bytes = Uint8Array.from(atob(match[2]), (c) => c.charCodeAt(0));
          if (bytes.length > 5 * 1024 * 1024)
            throw Error("画像は5MB以内にしてください");
          const path = `${documentId}/${attrs.title}`;
          const registered = await db
            .from("study_pending_uploads")
            .upsert(
              { path, document_id: documentId },
              { onConflict: "path", ignoreDuplicates: true },
            );
          if (registered.error) throw registered.error;
          const uploaded = await db.storage
            .from("study-images")
            .upload(path, bytes, { contentType: match[1] });
          // A stable, immutable attachment UUID makes lost-upload-response retries safe.
          if (
            uploaded.error &&
            !["409", "Duplicate"].includes(
              String(uploaded.error.statusCode ?? uploaded.error.name),
            ) &&
            !/already exists|duplicate/i.test(uploaded.error.message)
          )
            throw uploaded.error;
          return { ...node, attrs: { ...attrs, src: path, title: null } };
        }
        return Object.fromEntries(
          await Promise.all(
            Object.entries(node).map(async ([k, v]) => [k, await visit(v)]),
          ),
        );
      };
      return visit(body);
    },
    async cleanupPending(documentId) {
      if (!db) return;
      const pending = await db
        .from("study_pending_uploads")
        .select("path")
        .eq("document_id", documentId)
        .lt("created_at", new Date(Date.now() - 86400000).toISOString());
      if (pending.error) throw pending.error;
      const paths = (pending.data ?? []).map((p) => String(p.path));
      if (!paths.length) return;
      const removed = await db.storage.from("study-images").remove(paths);
      if (removed.error) throw removed.error;
      const cleared = await db
        .from("study_pending_uploads")
        .delete()
        .in("path", paths);
      if (cleared.error) throw cleared.error;
    },
    async signedURL(path) {
      if (!db || /^data:image\/(png|jpeg|webp);base64,/.test(path)) return path;
      const { data, error } = await db.storage
        .from("study-images")
        .createSignedUrl(path, 120);
      if (error) throw error;
      return data.signedUrl;
    },
    async copy(bucket, src, dest, destinationBucket) {
      if (!db) return;
      const { error } = await db.storage
        .from(bucket)
        .copy(src, dest, { destinationBucket });
      if (error) throw error;
    },
    async remove(bucket, paths) {
      if (!db) return;
      const { error } = await db.storage.from(bucket).remove(paths);
      if (error) throw error;
    },
    async uploadStudy(documentId, file) {
      if (file.size > 5 * 1024 * 1024)
        throw Error("画像は5MB以内にしてください");
      if (!["image/png", "image/jpeg", "image/webp"].includes(file.type))
        throw Error("PNG/JPEG/WebPのみ対応");
      if (db) {
        const path = `${documentId}/${id()}`;
        const { error } = await db.storage
          .from("study-images")
          .upload(path, file, { contentType: file.type });
        if (error) throw error;
        return path;
      }
      return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
    },
    async removeStudyImages(documentId) {
      if (!db) return;
      for (;;) {
        const { data, error } = await db.storage
          .from("study-images")
          .list(documentId, { limit: 100 });
        if (error) throw error;
        const paths = (data ?? []).map((f) => `${documentId}/${f.name}`);
        if (!paths.length) break;
        const removed = await db.storage.from("study-images").remove(paths);
        if (removed.error) throw removed.error;
      }
    },
  };
}
