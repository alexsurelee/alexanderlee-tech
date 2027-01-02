import { unified } from "@astrojs/markdown-remark";
import svelte from "@astrojs/svelte";
import mdx from "@astrojs/mdx";
import sitemap from "@astrojs/sitemap";
import sentry from "@sentry/astro/integration";
import { defineConfig } from "astro/config";
import remarkCode from "./src/code/markdown.server.ts";
import remarkAdmonitions from "./src/blog/admonitions.server.ts";
import artefactsDev from "./src/integrations/artefacts-dev.ts";
import coversDev from "./src/integrations/covers-dev.ts";

// https://astro.build/config
export default defineConfig({
  site: "https://alexanderlee.tech",
  prefetch: true,
  integrations: [
    mdx(),
    svelte(),
    sitemap({
      filter: (page) => !/^\/artefacts(?:\/|$)/.test(new URL(page).pathname),
    }),
    sentry({
      enabled: { client: true, server: false },
      org: "lee-computer",
      project: "alexanderlee-tech",
      authToken: process.env.SENTRY_AUTH_TOKEN,
      telemetry: false,
    }),
    artefactsDev(),
    coversDev(),
  ],
  markdown: {
    syntaxHighlight: false,
    processor: unified({ remarkPlugins: [remarkCode, remarkAdmonitions] }),
  },
});
