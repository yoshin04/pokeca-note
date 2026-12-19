import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { readFile, mkdir, writeFile, rename } from "node:fs/promises";
import { resolve } from "node:path";
import { allowedSpriteURL, remoteSpriteURL } from "./src/infrastructure/spriteSource.ts";
export default defineConfig({
  envDir: process.env.POKECA_PUBLIC_BUILD === "1" ? false : undefined,
  publicDir: false,
  build: { sourcemap: false },
  plugins: [
    react(),
    {
      name: "private-lan-pokemon-cache",
      apply: "serve",
      configureServer(server) {
        const root = resolve(".local-cache/pokemon");
        const pending = new Map<number, Promise<Uint8Array>>();
        server.middlewares.use(async (req, res, next) => {
          const url = new URL(req.url ?? "/", "http://localhost");
          if (!url.pathname.startsWith("/__pokemon/")) return next();
          res.setHeader("X-Content-Type-Options", "nosniff");
          res.setHeader("Cache-Control", "private, max-age=86400");
          try {
            if (url.pathname === "/__pokemon/catalog") {
              res.setHeader("Content-Type", "application/json; charset=utf-8");
              res.end(await readFile(resolve(root, "catalog.json")));
              return;
            }
            const match = /^\/__pokemon\/sprites\/([1-9][0-9]{0,4})\.png$/.exec(
              url.pathname,
            );
            if (!match) throw Error("invalid path");
            const id = Number(match[1]);
            const catalog = JSON.parse(
              await readFile(resolve(root, "catalog.json"), "utf8"),
            ) as { id: number }[];
            if (!catalog.some((p) => p.id === id)) throw Error("unknown id");
            const file = resolve(root, "sprites", `${id}.png`);
            let png: Uint8Array;
            try {
              png = await readFile(file);
            } catch {
              if (!pending.has(id))
                pending.set(
                  id,
                  (async () => {
                    const source = remoteSpriteURL(id);
                    if (!allowedSpriteURL(source))
                      throw Error("untrusted source");
                    const response = await fetch(source, {
                      redirect: "error",
                      signal: AbortSignal.timeout(6000),
                    });
                    if (
                      !response.ok ||
                      !response.headers
                        .get("content-type")
                        ?.startsWith("image/png")
                    )
                      throw Error("sprite unavailable");
                    const bytes = new Uint8Array(await response.arrayBuffer());
                    if (
                      bytes.length > 262144 ||
                      [137, 80, 78, 71, 13, 10, 26, 10].some(
                        (v, i) => bytes[i] !== v,
                      )
                    )
                      throw Error("not PNG");
                    await mkdir(resolve(root, "sprites"), { recursive: true });
                    const temp = `${file}.${Date.now()}.${Math.random()}.tmp`;
                    await writeFile(temp, bytes);
                    await rename(temp, file);
                    return bytes;
                  })().finally(() => pending.delete(id)),
                );
              png = await pending.get(id)!;
            }
            res.setHeader("Content-Type", "image/png");
            res.end(png);
          } catch {
            res.statusCode = 404;
            res.setHeader("Cache-Control", "no-store");
            res.end("Pokemon icon unavailable");
          }
        });
      },
    },
  ],
});
