# Third-party names and optional assets

No Pokémon images, card scans, sprite cache, screenshots, reference mockups, catalog dumps or third-party binary assets are distributed in this repository or build output. Textual examples are fictional application records; Pokémon names are used to describe the app's intended domain and are not a claim of affiliation.

The optional local adapter references [PokeAPI](https://pokeapi.co/) and [PokeAPI/sprites](https://github.com/PokeAPI/sprites). Its [LICENCE](https://github.com/PokeAPI/sprites/blob/master/LICENCE.txt) identifies The Pokémon Company as image copyright holder and includes repository CC0 text; neither that text nor API software licensing guarantees rights to third-party image content. This repository grants no rights to those materials.

The default application can run with text fallbacks. Only after independently reviewing rights and provider terms, a developer may choose to run `python3 scripts/cache-pokemon-icons.py` to prepare a small ignored local cache. It is not required for the static build. Do not commit or redistribute downloaded files. There is no official card catalog, code importer or legality engine.

Dependencies retain their own licenses. No license has yet been selected for the author's application code; public source visibility is not a blanket reuse grant.

The test source contains a minimal one-pixel PNG byte fixture for upload validation; it is not a card scan, sprite, photograph or member image. No downloaded image files are tracked.
