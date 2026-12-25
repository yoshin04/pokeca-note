import { expect, it } from "vitest";
import {
  fulfillsPracticeStudy,
  type ReferencedStudy,
} from "./study-submission";
it("requires the owned original, environment, matchup and explicit practice reference", () => {
  const requirement = {
    practiceId: "p",
    memberId: "me",
    environmentId: "e",
    usedDeckTypeId: "a",
    opponentDeckTypeId: "b",
  };
  const study: ReferencedStudy = {
    ownerId: "me",
    environmentId: "e",
    original: true,
    available: true,
    usedDeckTypeId: "a",
    opponentDeckTypeId: "b",
    sharedPracticeIds: ["p"],
  };
  expect(fulfillsPracticeStudy(requirement, study)).toBe(true);
  for (const changed of [
    { ownerId: "other" },
    { environmentId: "old" },
    { original: false },
    { available: false },
    { usedDeckTypeId: "other" },
    { opponentDeckTypeId: "other" },
    { sharedPracticeIds: ["q"] },
  ])
    expect(fulfillsPracticeStudy(requirement, { ...study, ...changed })).toBe(
      false,
    );
});
