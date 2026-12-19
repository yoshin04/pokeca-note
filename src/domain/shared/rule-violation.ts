export type ViolationCode =
  | "pokemon.limit"
  | "pokemon.identity"
  | "pokemon.duplicate"
  | "practice.invalid-time"
  | "practice.time-order";
/** Stable business failure identity. Human-facing wording belongs to presentation. */
export class DomainViolation extends Error {
  constructor(readonly code: ViolationCode) {
    super(code);
    this.name = "DomainViolation";
  }
}
