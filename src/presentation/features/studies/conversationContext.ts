import type { StoredRecord } from "../../../application/records/stored-record";
import type { ReviewTarget } from "./reviewTargets";
/** A route selects an existing permission boundary; it never grants one. */
export function conversationContext(
  document: StoredRecord,
  contexts: ReviewTarget[],
  practiceId: string,
): ReviewTarget | undefined {
  if (document.snapshot) {
    if (practiceId && document.practice_id !== practiceId) return;
    return contexts.find((c) => c.practiceId === null);
  }
  if (practiceId) return contexts.find((c) => c.practiceId === practiceId);
  return (
    contexts.find((c) => c.practiceId === null) ??
    (contexts.length === 1 ? contexts[0] : undefined)
  );
}
