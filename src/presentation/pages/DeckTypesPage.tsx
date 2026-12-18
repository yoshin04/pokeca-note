import "../style.css";

import { DeckTypeMaster } from "../features/decks/DeckTypeUI";

import type { AppController } from "../hooks/useAppController";
export function DeckTypesPage({
  model,
}: {
  model: Pick<
    AppController,
    | "save"
    | "rpc"
    | "page"
    | "routeId"
    | "setPage"
    | "clean"
    | "user"
    | "deckQuery"
    | "setDeckQuery"
    | "run"
    | "rows"
    | "role"
    | "message"
  >;
}) {
  const {
    save,
    rpc,
    page,
    routeId,
    setPage,
    clean,
    user,
    deckQuery,
    setDeckQuery,
    run,
    rows,
    role,
    message,
  } = model;
  return (
    <DeckTypeMaster
      query={deckQuery}
      onQuery={setDeckQuery}
      mode={page === "デッキ" ? "list" : "form"}
      editingId={page === "デッキ編集" ? routeId : undefined}
      onEdit={(id) => setPage(id ? "デッキ編集" : "デッキ登録", id ?? "new")}
      onList={() => setPage("デッキ")}
      types={rows("deck_types")}
      user={user}
      role={role}
      run={run}
      onSave={async (payload, id) => {
        if (id) await rpc("edit_deck_type", { target: id, payload });
        else await save("deck_types", payload);
        await message();
        clean();
        setPage("デッキ");
      }}
    />
  );
}
