# Alexander Lee

Alexander Lee’s personal website, primarily a blog, at [alexanderlee.tech](https://alexanderlee.tech).

Built with Astro, with Markdown and MDX posts, RSS, and a sitemap.

## Development

Use Node.js 22.23.4 or newer and pnpm. Run commands from the project root.
Use pnpm for all dependency management and project commands, and commit changes
to `pnpm-lock.yaml` when dependencies change. Do not introduce other package
manager lockfiles.

| Command | Action |
| :--- | :--- |
| `pnpm install` | Install dependencies |
| `pnpm astro dev --background` | Start the background development server |
| `pnpm astro dev status` | Check the server status |
| `pnpm astro dev logs` | Read server logs |
| `pnpm astro dev stop` | Stop the server |
| `pnpm typecheck` | Check Astro and TypeScript files |
| `pnpm build` | Build the site to `dist/` |
| `pnpm preview` | Preview the production build |

Work directly on `main`. Run `pnpm typecheck` and inspect IDE diagnostics before committing and pushing changes.

## Licensed fonts

The site uses Berkeley Mono, hosted separately on Cloudflare. Its licensed font
files are not included in this repository. No font setup is needed to build the site.

## Content and metadata

- Blog posts live in `src/content/blog/`.
- Pages live in `src/pages/`.
- Shared site title and description live in `src/consts.ts`.
- The production URL is configured in `astro.config.ts` and used for canonical URLs, RSS, and the sitemap.

## Blog publication

Create a post with `pnpm new:post "Post title"`. New Markdown files start as
drafts; Markdown and MDX use the same publication model:

```yaml
---
title: "Post title"
description: ""
status: draft
createdDate: "2026-11-10"
---
```

During local development (`pnpm astro dev --background`), drafts appear on the
blog and have their own pages, labelled “Draft” with their creation date.
Production builds exclude drafts from pages, listings, RSS, and the sitemap.
`pnpm preview` serves the production build, so it also excludes drafts. RSS remains
published-only during development. Draft source remains in the repository; this
does not hide it from anyone who can read the repository. Development previews
have no authentication, so anyone who can reach the dev server can see drafts.

To publish, change `status` to `published` and add
`publishedDate: "2026-11-12"`. Keep `createdDate` unchanged. The next build creates
the page and includes it in public indexes, ordered by publication date. To return
a post to draft, change its status and remove `publishedDate`; the next build
omits its page again. These states do not provide scheduled publication.

Both states require `createdDate`; only published posts may have (and must have)
`publishedDate`. An optional `updatedDate` records later edits. Dates are validated:
publication cannot precede creation, and updates cannot precede creation or
publication. Optional `heroImage` works in either state.

The domain schema and state types live in `src/blog/post.ts`. The content collection
adds Astro's image validation. Routes use `getVisiblePosts()` from
`src/blog/posts.server.ts`, which includes drafts only in development. RSS uses
the strict `getPublishedPosts()` query in every environment. The post layout
handles both states without assigning a publication date to drafts.

## Books

Books live in `src/content/books/`, one file per book, and appear on the
shelf at `/books/` and on the home page (part II). A review is optional: a book
with a `rating` and `verdict` is a review, and also goes in the RSS feed as
“Review: <title>”. Books use the same draft and published states as blog posts.

Add one from the ISBN of the edition you read:

```sh
pnpm new:book 9781526622426
```

The script fetches the book's details once, from Open Library first with gaps
filled from Google Books, so builds never touch the network. It downloads the
cover, resizes it to 200, 400 and 800 px WebP and AVIF (plus a JPEG for Open
Graph), picks spine colours with at least 4.5:1 contrast, uploads the files to
the R2 bucket under `covers/<isbn>/`, and writes a draft with the `book:` block
filled in. Set `read` (`"2026-Q3"`) and `format`, then choose:

- **Just read:** set `status: published` and `publishedDate`. The book goes on the
  shelf, and its page says “No review yet.” above anything written in the body.
- **Reading now:** set `read: reading`. The book goes first on the shelf with a
  bookmark in it. When you finish, change `read` to the quarter.
- **Reviewed:** also set `rating` (half stars out of five) and `verdict` (one
  line), and write the review, which may be left empty. A published book needs
  both or neither. When adding a review to a book already on the shelf, move
  `publishedDate` to the day the review goes out, since RSS dates it by that.

Set `links.storygraph` to a StoryGraph book UUID to link straight to its page
instead of a search. `pnpm new:review` still works as another name for the script.

- `--no-upload` keeps covers in `.covers-cache/` only. The dev server serves that
  folder at `/_covers`, which is where covers load from in development unless
  `PUBLIC_COVERS_BASE_URL` is set. Builds load them from
  `https://covers.alexanderlee.tech` (`COVERS_BASE_URL` in `src/consts.ts`).
- `--cover <file or URL>` uses that image instead. The sources are often missing a
  cover, have a tiny one, or show another edition; check it, and the title,
  subtitle, publisher and page count, before publishing.
- `--refresh` re-fetches the `book:` block of an existing entry and leaves
  everything else in the file alone. It undoes corrections made to that block by
  hand, and needs `--cover` again if you chose the cover.
- R2 credentials and an optional Google Books API key go in `.env`; see
  `.env.example`. Google's keyless quota is shared and often exhausted, in
  which case the script carries on with Open Library alone.

Outbound links (Open Library, Bookshop.org, Goodreads, StoryGraph, and Amazon,
disabled) are configured in one list, `BOOK_LINKS` in `src/consts.ts`.
Affiliate links get `rel="sponsored"` and a disclosure line.
The Bookshop.org link is an ISBN search rather than a direct book page.

## Artefacts

Add standalone `.html` documents to `public/artefacts/`. For example,
`public/artefacts/project-name/pr-123.html` gets a viewer page at
`https://alexanderlee.tech/artefacts/view/project-name/pr-123/` for linking from PRs.
Keep published paths stable so existing PR links continue to work.

The `/artefacts/` page automatically lists HTML files alphabetically by their
relative paths, including subdirectories. No manifest or frontmatter is needed.
The catalogue updates on each site build; it shows an empty state until the first
document is added. Search is not implemented yet.

During development, adding, removing, or renaming an HTML artefact automatically
restarts the dev server to refresh viewer routes. Bulk file changes are debounced.
Editing an existing document uses the normal development reload.

Artefact catalogue and viewer pages include a `noindex` meta tag and are excluded
from the sitemap. `public/_headers` applies `X-Robots-Tag: noindex` to the entire
`/artefacts` section on Cloudflare, including standalone HTML documents and assets,
without requiring changes to individual files. These headers apply after deployment;
Astro's local dev server does not read `_headers`.

Each viewer page uses the site's header and footer with a wide, scrollable iframe
and an “Open standalone” link. HTML documents are copied unchanged and loaded from
their original `/artefacts/project-name/pr-123.html` URLs inside the iframe, so
their styles and scripts work independently of the site's client router. Place any
supporting assets alongside them and use relative URLs. Only HTML documents are
listed. These are public, trusted documents running on the site's origin.
`public/artefacts/index.html` is reserved for the generated catalogue; use a
different filename or a subdirectory for an artefact named `index.html`.
The `public/artefacts/view/` directory is also reserved for generated viewer pages.

## Storybook

Run `pnpm storybook` to browse component stories at `http://localhost:6006`.
Run `pnpm build-storybook` to generate a static Storybook in `storybook-static/`.

Stories live alongside components as `src/components/*.stories.js`. The preview
loads the site's global styles and fonts, and serves assets from `public/`.
The initial stories cover `FormattedDate` and `Footer`.

This project uses the [community Astro framework](https://github.com/storybook-astro/storybook-astro).
Astro stories in static builds are pre-rendered; use the development server to
preview changes to args with Controls.

## Credit

Started from the Astro blog template, whose theme is based on [Bear Blog](https://github.com/HermanMartinus/bearblog/).
