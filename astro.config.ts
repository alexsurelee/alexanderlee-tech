import { unified } from "@astrojs/markdown-remark";
import svelte from "@astrojs/svelte";
import mdx from "@astrojs/mdx";
import sitemap from "@astrojs/sitemap";
import { defineConfig } from "astro/config";
import remarkCode from "./src/code/markdown.server.ts";
import remarkAdmonitions from "./src/blog/admonitions.server.ts";
import artefactsDev from "./src/integrations/artefacts-dev.ts";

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
    artefactsDev(),
  ],
  markdown: {
    syntaxHighlight: false,
    processor: unified({ remarkPlugins: [remarkCode, remarkAdmonitions] }),
  },
});
