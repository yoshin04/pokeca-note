import type { SupabaseClient } from "@supabase/supabase-js";
import type { Repository } from "../application/ports";
import type { StoredRecord } from "../application/records/stored-record";
import { validatePokemonChoices } from "../domain/decks/representative-pokemon";
export function createSupabaseRepository(db: SupabaseClient): Repository {
  const localId = () => globalThis.crypto.randomUUID();
  async function list(table: string): Promise<StoredRecord[]> {
    const { data, error } = await db.from(table).select("*");
    if (error) throw error;
    return data as StoredRecord[];
  }
  async function save(table: string, row: Record<string, unknown>) {
    if (table === "deck_types" && row.representative_pokemon !== undefined)
      validatePokemonChoices(row.representative_pokemon);
    if (table === "documents" && row.id && row.revision === undefined) {
      const { data, error } = await db.rpc("create_document_once", {
        target: row.id,
        payload: row,
      });
      if (error) throw error;
      return data as StoredRecord;
    }
    if (table === "documents" && row.id && row.revision !== undefined) {
      const { data, error } = await db.rpc("edit_document", {
        target: row.id,
        expected_revision: row.revision,
        payload: row,
      });
      if (error) throw error;
      return data as StoredRecord;
    }
    if (table === "participants") {
      // INSERT ... ON CONFLICT DO NOTHING: retain existing owner-only INSERT RLS.
      const { error } = await db.from(table).upsert(row, {
        onConflict: "practice_id,user_id",
        ignoreDuplicates: true,
      });
      if (error) throw error;
      return row as StoredRecord;
    }
    const request = row.id
      ? db
          .from(table)
          .update(
            Object.fromEntries(
              Object.entries(row).filter(([key]) => key !== "id"),
            ),
          )
          .eq("id", row.id)
      : db.from(table).insert(row);
    const { data, error } = await request.select().single();
    if (error) throw error;
    return data as StoredRecord;
  }
  async function remove(table: string, id: string) {
    const { error } = await db.from(table).delete().eq("id", id);
    if (error) throw error;
  }
  async function rpc(
    name: string,
    args: Record<string, unknown>,
  ): Promise<unknown> {
    const { data, error } = await db.rpc(name, args);
    if (error) throw error;
    return data;
  }

  return { list, save, remove, rpc, localId };
}
