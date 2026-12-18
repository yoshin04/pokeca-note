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
