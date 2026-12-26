import { z } from 'astro/zod';
import { date, publicationSchema } from '../blog/post';
import { isValidIsbn13 } from './isbn';

const hex = z.string().regex(/^#[0-9a-f]{6}$/i, 'Use a six-digit hex colour like #8b6a3e.');
const positiveInt = z.number().int().positive();
const centimetres = z.number().positive().max(100);

export const metadataSources = ['openlibrary', 'googlebooks'] as const;
export type MetadataSource = (typeof metadataSources)[number];

/**
 * Facts about the book. `pnpm new:book` writes this block and
 * `pnpm new:book --refresh` rewrites it; it may also be edited by hand.
 */
export const bookSchema = z.object({
  isbn: z.string().refine(isValidIsbn13, 'Use a valid ISBN-13 without hyphens.'),
  title: z.string().min(1),
  subtitle: z.string().min(1).optional(),
  authors: z.array(z.string().min(1)).min(1),
  publisher: z.string().min(1).optional(),
  year: z.number().int().min(1000).max(3000).optional(),
  pages: positiveInt.optional(),
  /** Trim size in centimetres. */
  dimensions: z.object({ height: centimetres, width: centimetres }).optional(),
  /** Cover images live outside the repository, under `<COVERS_BASE_URL>/<key>/`. */
  cover: z.object({
    key: z.string().regex(/^covers\/\d{13}$/),
    width: positiveInt,
    height: positiveInt,
    /** Widths uploaded as `<width>.webp` and `<width>.avif`, smallest first. */
    widths: z.array(positiveInt).min(1),
  }).optional(),
  spineColour: hex,
  /** Text colour for the spine, at least 4.5:1 against spineColour. */
  spineText: hex,
  source: z.object({
    from: z.array(z.enum(metadataSources)).min(1),
    fetched: date,
  }),
});

/** "2026-Q3", the year and quarter the book was finished, or "reading" until then. */
export const readSchema = z.string().regex(/^(\d{4}-Q[1-4]|reading)$/, 'Use a year and quarter like "2026-Q3", or "reading".');

export const bookFormats = ['print', 'ebook', 'audio'] as const;

export const bookEntrySchema = publicationSchema({
  book: bookSchema,
  read: readSchema,
  format: z.enum(bookFormats),
  /** Out of five, in half stars. Set with the verdict to make the entry a review. */
  rating: z.number().min(0.5).max(5).multipleOf(0.5).optional(),
  /** One line. Set with the rating to make the entry a review. */
  verdict: z.string().optional(),
  links: z.object({
    /** The book's UUID from its app.thestorygraph.com/books/<uuid> address. */
    storygraph: z.uuid().optional(),
  }).optional(),
}).superRefine((entry, context) => {
  if (isReading(entry.read)) {
    for (const field of ['rating', 'verdict'] as const) {
      if (entry[field]) context.addIssue({ code: 'custom', path: [field], message: 'A book you are still reading cannot be reviewed. Set `read` to the quarter you finished it.' });
    }
    return;
  }
  // A book can be published as just read, with neither; half a review cannot.
  if (entry.status !== 'published') return;
  const verdict = !!entry.verdict?.trim();
  if (verdict && entry.rating === undefined) {
    context.addIssue({ code: 'custom', path: ['rating'], message: 'A published verdict needs a rating. Leave out both for a book you have only read.' });
  }
  if (!verdict && entry.rating !== undefined) {
    context.addIssue({ code: 'custom', path: ['verdict'], message: 'A published rating needs a verdict. Leave out both for a book you have only read.' });
  }
});

export type Entry = z.infer<typeof bookEntrySchema>;
export type Book = z.infer<typeof bookSchema>;
export type PublishedEntry = Extract<Entry, { status: 'published' }>;

export function isPublishedEntry<T extends { data: Entry }>(
  entry: T,
): entry is T & { data: PublishedEntry } {
  return entry.data.status === 'published';
}

/** Whether an entry is a review, rather than only a book that was read. */
export function isReviewed<T extends { rating?: number; verdict?: string }>(
  entry: T,
): entry is T & { rating: number; verdict: string } {
  return entry.rating !== undefined && !!entry.verdict?.trim();
}

export function isReading(read: string): boolean {
  return read === 'reading';
}

export interface ReadQuarter { year: number; quarter: number }

export function parseRead(read: string): ReadQuarter {
  const [, year, quarter] = read.match(/^(\d{4})-Q([1-4])$/) ?? [];
  if (!year) throw new Error(`Invalid read quarter: ${read}`);
  return { year: Number(year), quarter: Number(quarter) };
}

/** "Q3 2026" */
export function readLabel(read: string): string {
  const { year, quarter } = parseRead(read);
  return `Q${quarter} ${year}`;
}

/** "Read in Q3 2026" or "Reading now" */
export function readPhrase(read: string): string {
  return isReading(read) ? 'Reading now' : `Read in ${readLabel(read)}`;
}

/** The quarter containing `date`, as written in frontmatter. */
export function quarterOf(date: Date): string {
  return `${date.getFullYear()}-Q${Math.floor(date.getMonth() / 3) + 1}`;
}

interface Shelved {
  id: string;
  data: { read: string; publishedDate?: Date; createdDate: Date };
}

/** Shelf order: books being read, then most recently read, then most recently published. */
export function shelfOrder<T extends Shelved>(entries: T[]): T[] {
  // "2026-Q3" sorts correctly as a string.
  return [...entries].sort((a, b) =>
    Number(isReading(b.data.read)) - Number(isReading(a.data.read))
    || b.data.read.localeCompare(a.data.read)
    || (b.data.publishedDate ?? b.data.createdDate).valueOf()
      - (a.data.publishedDate ?? a.data.createdDate).valueOf()
    || a.id.localeCompare(b.id));
}

/** Throws when two entries share an ISBN: there is one entry per book. */
export function assertOneEntryPerBook(entries: { id: string; data: { book: { isbn: string } } }[]): void {
  const seen = new Map<string, string>();
  for (const entry of entries) {
    const other = seen.get(entry.data.book.isbn);
    if (other) {
      throw new Error(`Books ${other} and ${entry.id} are both for ISBN ${entry.data.book.isbn}.`);
    }
    seen.set(entry.data.book.isbn, entry.id);
  }
}

/** Surnames only, as on a real spine: "Newman", "Thomas & Hunt", "Gamma, Helm & Vlissides". */
export function spineAuthors(authors: string[]): string {
  // Keep lowercase particles with the surname, as in "van Rossum".
  const surnames = authors.map((name) => name.match(/(?:\s\p{Ll}[\p{L}'’]*)*\s\S+$/u)?.[0].trim() ?? name);
  return surnames.length < 2 ? surnames.join('') : `${surnames.slice(0, -1).join(', ')} & ${surnames.at(-1)}`;
}

export const SPINE = {
  minPages: 120, maxPages: 900, minWidth: 18, maxWidth: 56, defaultPages: 320,
  minHeightCm: 17, maxHeightCm: 25, minHeight: 78, maxHeight: 100, defaultHeight: 88,
} as const;

function scale(value: number, [inMin, inMax]: [number, number], [outMin, outMax]: [number, number]) {
  const t = Math.min(1, Math.max(0, (value - inMin) / (inMax - inMin)));
  return outMin + t * (outMax - outMin);
}

/** Spine thickness in pixels and height as a percentage of the shelf. */
export function spineSize(book: Pick<Book, 'pages' | 'dimensions'>): { width: number; height: number } {
  const width = scale(book.pages ?? SPINE.defaultPages, [SPINE.minPages, SPINE.maxPages], [SPINE.minWidth, SPINE.maxWidth]);
  const height = book.dimensions
    ? scale(book.dimensions.height, [SPINE.minHeightCm, SPINE.maxHeightCm], [SPINE.minHeight, SPINE.maxHeight])
    : SPINE.defaultHeight;
  return { width: Math.round(width), height: Math.round(height) };
}
