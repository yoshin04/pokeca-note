import { DomainViolation } from "../shared/rule-violation.ts";
export type PokemonChoice = { id: number; name: string; english?: string };
export function validPokemonId(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value > 0 &&
    value <= 20000
  );
}
export function validatePokemonChoices(value: unknown): PokemonChoice[] {
  if (!Array.isArray(value) || value.length > 2)
    throw new DomainViolation("pokemon.limit");
  const seen = new Set<number>();
  return value.map((p) => {
    if (
      !p ||
      !validPokemonId(p.id) ||
      typeof p.name !== "string" ||
      !p.name.trim() ||
      p.name.length > 100
    )
      throw new DomainViolation("pokemon.identity");
    if (seen.has(p.id)) throw new DomainViolation("pokemon.duplicate");
    seen.add(p.id);
    return { id: p.id, name: p.name };
  });
}
