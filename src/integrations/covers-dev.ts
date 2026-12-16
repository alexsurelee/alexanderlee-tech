import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import type { AstroIntegration } from "astro";

const TYPES: Record<string, string> = { ".webp": "image/webp", ".avif": "image/avif", ".jpg": "image/jpeg" };

/**
 * Serves `.covers-cache/` at /_covers on the dev server, so reviews show the
 * covers `pnpm new:review` saved locally before (or without) uploading to R2.
 * Builds never read it; production covers come from COVERS_BASE_URL.
 */
export default function coversDev(): AstroIntegration {
  return {
    name: "covers-dev",
    hooks: {
      "astro:server:setup": ({ server }) => {
        const root = resolve(".covers-cache");
        server.middlewares.use("/_covers", (request, response, next) => {
          const path = resolve(root, "." + decodeURIComponent(new URL(request.url ?? "/", "http://dev").pathname));
          const type = TYPES[extname(path)];
          if (!type || !path.startsWith(root + sep)) return next();
          stat(path).then(
            (file) => {
              if (!file.isFile()) return next();
              response.setHeader("Content-Type", type);
              response.setHeader("Content-Length", file.size);
              createReadStream(path).pipe(response);
            },
            () => next(),
          );
        });
      },
    },
  };
}
