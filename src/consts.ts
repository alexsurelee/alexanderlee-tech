import type { BookLinkConfig } from './books/links';

export const SITE_TITLE = 'Alexander Lee';
export const SITE_DESCRIPTION = 'The personal website and blog of Alexander Lee. Thoughts, notes, and things I’m learning along the way.';

/**
 * Where book covers are served from. Production uses the public R2 bucket.
 * The dev server serves the local cache written by `pnpm new:review`
 * (`.covers-cache/`) at /_covers; set PUBLIC_COVERS_BASE_URL to use R2 instead.
 */
export const COVERS_BASE_URL: string = import.meta.env.PUBLIC_COVERS_BASE_URL
  || (import.meta.env.DEV ? '/_covers' : 'https://covers.alexanderlee.tech');

/** Amazon Associates tracking ID. Set it and enable the Amazon link once accepted. */
const AMAZON_ASSOCIATES_TAG = '';

/** Outbound links on each review, in display order. Add, reorder or disable here. */
export const BOOK_LINKS: readonly BookLinkConfig[] = [
  {
    id: 'openlibrary',
    label: 'Open Library',
    enabled: true,
    href: ({ isbn13 }) => `https://openlibrary.org/isbn/${isbn13}`,
  },
  {
    id: 'bookshop',
    label: 'Bookshop.org',
    enabled: true,
    // An ISBN search, rather than a direct book address.
    href: ({ isbn13 }) => `https://bookshop.org/search?keywords=${isbn13}`,
  },
  {
    id: 'goodreads',
    label: 'Goodreads',
    enabled: true,
    href: ({ isbn13 }) => `https://www.goodreads.com/book/isbn/${isbn13}`,
  },
  {
    id: 'storygraph',
    label: 'StoryGraph',
    enabled: true,
    // A known book page replaces the search.
    href: ({ isbn13, links }) => links?.storygraph
      ? `https://app.thestorygraph.com/books/${links.storygraph}`
      : `https://app.thestorygraph.com/browse?search_term=${isbn13}`,
  },
  {
    id: 'amazon',
    label: 'Amazon',
    enabled: false,
    affiliate: true,
    // Amazon's /dp/ addresses take an ISBN-10, which 979 ISBNs lack.
    href: ({ isbn10 }) => isbn10 && AMAZON_ASSOCIATES_TAG
      ? `https://www.amazon.com/dp/${isbn10}?tag=${AMAZON_ASSOCIATES_TAG}`
      : undefined,
  },
];
