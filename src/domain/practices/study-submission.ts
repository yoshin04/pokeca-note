export type PracticeStudyRequirement = {
  practiceId: string;
  memberId: string;
  environmentId: string;
  usedDeckTypeId: string;
  opponentDeckTypeId: string;
};
export type ReferencedStudy = {
  ownerId: string;
  environmentId: string;
  original: boolean;
  available: boolean;
  usedDeckTypeId?: string;
  opponentDeckTypeId?: string;
  sharedPracticeIds: readonly string[];
};
/** A saved study alone is not a submission to a specific practice and matchup. */
export function fulfillsPracticeStudy(
  requirement: PracticeStudyRequirement,
  study: ReferencedStudy,
): boolean {
  return Boolean(
    requirement.environmentId &&
    requirement.usedDeckTypeId &&
    requirement.opponentDeckTypeId &&
    study.ownerId === requirement.memberId &&
    study.original &&
    study.available &&
    study.environmentId === requirement.environmentId &&
    study.usedDeckTypeId === requirement.usedDeckTypeId &&
    study.opponentDeckTypeId === requirement.opponentDeckTypeId &&
    study.sharedPracticeIds.includes(requirement.practiceId),
  );
}
