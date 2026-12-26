/** Which element stays with the reader when moving between two pages. */
export type Pair =
  /** A spine on the shelf and the cover on that book's page. */
  | { kind: 'book'; page: string; opening: boolean }
  /** A title in the home page contents and that post's heading. */
  | { kind: 'title'; page: string; opening: boolean };

function normalise(pathname: string): string {
  return pathname.endsWith('/') ? pathname : `${pathname}/`;
}

/**
 * The pair shared by two pages, or undefined when they only fade. `page` is the
 * book or post, and `opening` is true when moving towards it from the listing.
 */
export function pairFor(from: string, to: string): Pair | undefined {
  const [a, b] = [normalise(from), normalise(to)];
  const match = (listing: string, page: string) => {
    if (listing === '/books/' && /^\/books\/.+/.test(page)) return 'book' as const;
    if (listing === '/' && /^\/blog\/.+/.test(page)) return 'title' as const;
  };
  const opens = match(a, b);
  if (opens) return { kind: opens, page: b, opening: true };
  const closes = match(b, a);
  if (closes) return { kind: closes, page: a, opening: false };
}
