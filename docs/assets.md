# Third-party names and runtime images

No Pokémon images, card scans, sprite cache, screenshots, reference mockups, catalog dumps or third-party binary assets are distributed in this repository or build output. Textual examples are fictional application records; Pokémon names are used to describe the app's intended domain and are not a claim of affiliation.

The production adapter retrieves four public species/variety/form CSV files from the official [PokeAPI/pokeapi repository](https://github.com/PokeAPI/pokeapi), and displays PNGs directly from [PokeAPI/sprites](https://github.com/PokeAPI/sprites). The [official API documentation](https://pokeapi.co/v2) describes free, unauthenticated consumption and asks consumers to cache resources. Its [sprites documentation](https://pokeapi.co/sprites) provides the image URLs. PokeAPI is a community project, not the Pokémon rights holder.

The sprites [LICENCE](https://github.com/PokeAPI/sprites/blob/master/LICENCE.txt) identifies The Pokémon Company as image copyright holder and also includes CC0 text. CC0 only applies to rights the affirmer can waive; it does not guarantee clearance of character, trademark or third-party rights. Some sprites have community contributors. Neither this application nor an external image URL grants a new image license or claims official affiliation. The data/software [license notice](https://github.com/PokeAPI/pokeapi/blob/master/LICENSE.md) credits Paul Hallett and PokéAPI contributors and identifies Nintendo's character-name trademarks.

No sprite, full catalog or local cache is uploaded to Pages. Runtime requests go from the user's browser to pinned paths on `raw.githubusercontent.com`; CSP allows only the four fixed CSV paths for fetch and the chosen sprite directory for images. Search keystrokes stay local. Requests omit credentials and referrers; Supabase keys, account data, notes and invite tokens are not sent there. The provider still receives normal network information such as the browser IP and user agent.

Parsed public names are cached in browser localStorage for seven days and reused in memory; a validated stale cache remains usable during a network failure. Images use browser HTTP caching and lazy loading. No proxy, server-side sprite cache or bulk image download is used in production. Cache/storage denial does not disable an otherwise successful fetch. See [public Pokémon selection](public-pokemon.md) for pinned revisions, failure handling and verification scope.

The optional development adapter still supports an ignored local cache prepared with `python3 scripts/cache-pokemon-icons.py`; this is separate from the production network adapter. Do not commit or deploy downloaded files. There is no official card catalog, code importer or legality engine.

Dependencies retain their own licenses. No license has yet been selected for the author's application code; public source visibility is not a blanket reuse grant.

The test source contains a minimal one-pixel PNG byte fixture for upload validation; it is not a card scan, sprite, photograph or member image. No downloaded image files are tracked.
