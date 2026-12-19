import type { PokemonCatalog } from "../application/ports";
import { localSpritePath } from "./spriteSource";
export function createPokemonCatalog(enabled: boolean): PokemonCatalog {
  return {
    async load() {
      if (!enabled) throw Error("Image source not configured for this build");
      const response = await fetch("/__pokemon/catalog");
      if (!response.ok) throw Error("Catalog unavailable");
      return response.json();
    },
    spritePath(id) {
      return localSpritePath(id, enabled);
    },
  };
}
