import { toIsbn10 } from './isbn';

export interface LinkContext {
  isbn13: string;
  /** Absent for 979 ISBNs. */
  isbn10?: string;
  links?: { storygraph?: string };
}

export interface BookLinkConfig {
  id: string;
  label: string;
  enabled: boolean;
  /** Affiliate links carry rel="sponsored" and a disclosure line. */
  affiliate?: boolean;
  /** Undefined when the shop has no address for this book. */
  href: (book: LinkContext) => string | undefined;
}

export interface BookLink {
  id: string;
  label: string;
  href: string;
  affiliate: boolean;
}

/** The enabled links for a book, in configured order. */
export function bookLinks(
  config: readonly BookLinkConfig[],
  book: { isbn: string },
  links?: LinkContext['links'],
): BookLink[] {
  const context: LinkContext = { isbn13: book.isbn, isbn10: toIsbn10(book.isbn), links };
  return config.flatMap((link) => {
    const href = link.enabled ? link.href(context) : undefined;
    return href ? [{ id: link.id, label: link.label, href, affiliate: link.affiliate ?? false }] : [];
  });
}
