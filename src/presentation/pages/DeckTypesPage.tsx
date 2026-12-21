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
    | "markDirty"
    | "user"
    | "deckQuery"
    | "setDeckQuery"
    | "run"
    | "rows"
    | "role"
    | "message"
    | "current"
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
      mode={page === "deck-types" ? "list" : "form"}
      editingId={page === "deck-edit" ? routeId : undefined}
      onEdit={(id) => setPage(id ? "deck-edit" : "deck-new", id ?? "new")}
      onList={() => setPage("deck-types")}
      types={rows("deck_types")}
      environments={rows("environments")}
      current={model.current}
      user={user}
      role={role}
      onDirty={model.markDirty}
      run={run}
      onSave={async (payload, id) => {
        if (id) await rpc("edit_deck_type", { target: id, payload });
        else await save("deck_types", payload);
        await message();
        clean();
        setPage("deck-types");
      }}
    />
  );
}
