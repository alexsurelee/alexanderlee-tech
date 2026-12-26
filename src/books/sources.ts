/**
 * Book metadata from Open Library and Google Books, reduced to the fields a
 * book entry keeps. Parsing is separate from fetching so it can be tested
 * against saved responses.
 */
import type { MetadataSource } from './entry';

export interface BookFacts {
  title?: string;
  subtitle?: string;
  authors?: string[];
  publisher?: string;
  year?: number;
  pages?: number;
  dimensions?: { height: number; width: number };
}

export interface SourceResult {
  source: MetadataSource;
  facts: BookFacts;
  /** Cover image URLs, best first. */
  covers: string[];
}

// Open Library ---------------------------------------------------------------

type OLText = string | { value?: string };
interface OLRef { key: string }
export interface OLEdition {
  title?: string;
  subtitle?: string;
  publishers?: string[];
  publish_date?: string;
  number_of_pages?: number;
  physical_dimensions?: string;
  authors?: OLRef[];
  works?: OLRef[];
  covers?: number[];
}
export interface OLWork {
  title?: string;
  subtitle?: string;
  authors?: { author?: OLRef }[];
  covers?: number[];
  description?: OLText;
}
export interface OLAuthor { name?: string; personal_name?: string }

export function openLibraryCoverUrl(id: number): string {
  // default=false returns 404 rather than a blank image when there is no cover.
  return `https://covers.openlibrary.org/b/id/${id}-L.jpg?default=false`;
}

/** Author keys from the edition, else from its work. */
export function openLibraryAuthorKeys(edition: OLEdition, work?: OLWork): string[] {
  const keys = edition.authors?.map((author) => author.key)
    ?? work?.authors?.flatMap((entry) => entry.author ? [entry.author.key] : [])
    ?? [];
  return [...new Set(keys)];
}

export function fromOpenLibrary(edition: OLEdition, work: OLWork | undefined, authors: OLAuthor[]): SourceResult {
  let title = clean(edition.title);
  let subtitle = clean(edition.subtitle);
  // Some editions fold the subtitle into the title.
  if (title && !subtitle && title.includes(': ')) {
    [title, subtitle] = splitOnce(title, ': ');
  }
  if (!subtitle && work?.subtitle && clean(work.title) === title) subtitle = clean(work.subtitle);

  const coverIds = [...(edition.covers ?? []), ...(work?.covers ?? [])].filter((id) => id > 0);
  return {
    source: 'openlibrary',
    facts: {
      title,
      subtitle,
      authors: nonEmpty(authors.map((author) => clean(author.name ?? author.personal_name)).filter(isString)),
      publisher: clean(edition.publishers?.[0]),
      year: yearOf(edition.publish_date),
      pages: positive(edition.number_of_pages),
      dimensions: parseDimensions(edition.physical_dimensions),
    },
    covers: [...new Set(coverIds)].map(openLibraryCoverUrl),
  };
}

// Google Books ---------------------------------------------------------------

export interface GoogleVolume {
  id?: string;
  volumeInfo?: {
    title?: string;
    subtitle?: string;
    authors?: string[];
    publisher?: string;
    publishedDate?: string;
    pageCount?: number;
    dimensions?: { height?: string; width?: string; thickness?: string };
    imageLinks?: Partial<Record<'smallThumbnail' | 'thumbnail' | 'small' | 'medium' | 'large' | 'extraLarge', string>>;
  };
}

const GOOGLE_IMAGE_SIZES = ['extraLarge', 'large', 'medium', 'small', 'thumbnail'] as const;

export function fromGoogleBooks(volume: GoogleVolume): SourceResult {
  const info = volume.volumeInfo ?? {};
  const height = centimetres(info.dimensions?.height);
  const width = centimetres(info.dimensions?.width);
  return {
    source: 'googlebooks',
    facts: {
      title: clean(info.title),
      subtitle: clean(info.subtitle),
      authors: nonEmpty((info.authors ?? []).map(clean).filter(isString)),
      publisher: clean(info.publisher),
      year: yearOf(info.publishedDate),
      pages: positive(info.pageCount),
      dimensions: height && width ? { height, width } : undefined,
    },
    covers: GOOGLE_IMAGE_SIZES.flatMap((size) => {
      const url = info.imageLinks?.[size];
      // The page-curl effect is drawn onto the image; ask for it without.
      return url ? [url.replace(/^http:/, 'https:').replace(/&edge=curl/, '')] : [];
    }),
  };
}

// Merging --------------------------------------------------------------------

export interface MergedFacts {
  facts: BookFacts;
  /** Which source supplied each field. */
  origin: Partial<Record<keyof BookFacts, MetadataSource>>;
  /** Sources that supplied at least one field, in priority order. */
  from: MetadataSource[];
  covers: string[];
}

const FIELDS = ['title', 'subtitle', 'authors', 'publisher', 'year', 'pages', 'dimensions'] as const;

/** Each field from the first source that has it; covers from every source, in order. */
export function mergeSources(results: SourceResult[]): MergedFacts {
  const facts: BookFacts = {};
  const origin: MergedFacts['origin'] = {};
  for (const field of FIELDS) {
    const result = results.find((candidate) => candidate.facts[field] !== undefined);
    if (result) {
      (facts as Record<string, unknown>)[field] = result.facts[field];
      origin[field] = result.source;
    }
  }
  const from = results.map((result) => result.source).filter((source) => Object.values(origin).includes(source));
  return { facts, origin, from, covers: results.flatMap((result) => result.covers) };
}

/** Fields an entry would like but no source supplied. */
export function missingFields(facts: BookFacts): (keyof BookFacts)[] {
  return FIELDS.filter((field) => facts[field] === undefined);
}

// Helpers --------------------------------------------------------------------

function clean(text: string | undefined): string | undefined {
  const value = text?.replace(/\s+/g, ' ').trim();
  return value || undefined;
}

function isString(value: string | undefined): value is string {
  return value !== undefined;
}

function nonEmpty<T>(items: T[]): T[] | undefined {
  return items.length ? items : undefined;
}

function positive(value: number | undefined): number | undefined {
  return value && Number.isInteger(value) && value > 0 ? value : undefined;
}

function splitOnce(text: string, separator: string): [string, string] {
  const index = text.indexOf(separator);
  return [text.slice(0, index).trim(), text.slice(index + separator.length).trim()];
}

export function yearOf(date: string | undefined): number | undefined {
  const year = date?.match(/\b(\d{4})\b/)?.[1];
  return year ? Number(year) : undefined;
}

const UNIT_CM: Record<string, number> = { cm: 1, centimeter: 1, centimeters: 1, centimetre: 1, centimetres: 1,
  mm: 0.1, in: 2.54, inch: 2.54, inches: 2.54 };

function centimetres(measure: string | undefined): number | undefined {
  const match = measure?.trim().match(/^([\d.]+)\s*([a-z]+)$/i);
  const factor = match && UNIT_CM[match[2].toLowerCase()];
  return factor ? round(Number(match[1]) * factor) : undefined;
}

/** "24.2 x 16.2 x 3.9 centimeters" (height × width × depth) as centimetres. */
export function parseDimensions(text: string | undefined): BookFacts['dimensions'] {
  const match = text?.trim().match(/^([\d.]+)\s*x\s*([\d.]+)(?:\s*x\s*[\d.]+)?\s*([a-z]+)$/i);
  const factor = match && UNIT_CM[match[3].toLowerCase()];
  if (!factor) return undefined;
  const height = round(Number(match[1]) * factor);
  const width = round(Number(match[2]) * factor);
  return height > 0 && width > 0 ? { height, width } : undefined;
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}
