import { expect, it } from "vitest";
import { typeSeeds } from "../../../infrastructure/demoSeeds";
import { selectedType, typeLabel } from "./deckViewModel";
it("keeps a saved descriptor despite later master renaming", () => {
  const saved = {
    id: "d",
    metadata: { used_type: { ...typeSeeds[1], name: "保存時ボム" } },
  };
  expect(
    selectedType(saved, "used", [{ ...typeSeeds[1], name: "新名" }])?.name,
  ).toBe("保存時ボム");
});
it("resolves old deck links and retains family/type without a card list", () => {
  const old = {
    id: "d",
    metadata: {
      deck: "old",
      deckSnapshot: { family: "ドラパルト", variant: "旧型", mascot: "ド" },
    },
  };
  const result = selectedType(old, "used", []);
  expect(typeLabel(result)).toBe("ドラパルト / 旧型");
  expect(result?.id).toBe("old");
  expect(result?.icon).toBe("ド");
});

it("retains the saved environment and never infers a missing historical environment from live types", () => {
  const live = { ...typeSeeds[1], environment_id: "current" };
  const old = { id: "study", metadata: { used_type: { ...typeSeeds[1] } } };
  expect(selectedType(old, "used", [live])?.environment_id).toBeUndefined();
  const legacy = { id: "study", metadata: { from: typeLabel(live) } };
  expect(selectedType(legacy, "used", [live])?.environment_id).toBeNull();
  const legacySnapshot = {
    id: "study",
    metadata: { deck: live.id, deckSnapshot: { environment_id: "past" } },
  };
  expect(selectedType(legacySnapshot, "used", [live])?.environment_id).toBe(
    "past",
  );
  const saved = {
    id: "study",
    metadata: { used_type: { ...typeSeeds[1], environment_id: "past" } },
  };
  expect(selectedType(saved, "used", [live])?.environment_id).toBe("past");
});
