import type { SupabaseClient } from "@supabase/supabase-js";
import type { ImageStore } from "../application/ports";
export function createImages(
  db: SupabaseClient | null,
  id: () => string,
): ImageStore {
  return {
    async signedURL(path) {
      if (!db) return path;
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
