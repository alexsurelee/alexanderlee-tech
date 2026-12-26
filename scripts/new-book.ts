import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Console, Effect } from 'effect';
import { Argument, CliError, Command, Flag, Prompt } from 'effect/cli';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { clothColour, spineColours, toHex } from '../src/books/colour.ts';
import { COVER_WIDTHS } from '../src/books/covers.ts';
import { isbnOf, renderBookFile, replaceBookBlock, type BookBlock } from '../src/books/frontmatter.ts';
import { normaliseIsbn } from '../src/books/isbn.ts';
import { quarterOf } from '../src/books/entry.ts';
import {
  fromGoogleBooks, fromOpenLibrary, mergeSources, missingFields, openLibraryAuthorKeys,
  type GoogleVolume, type OLAuthor, type OLEdition, type OLWork, type SourceResult,
} from '../src/books/sources.ts';

const BOOKS = join('src', 'content', 'books');
const CACHE = '.covers-cache';
const USER_AGENT = 'alexanderlee.tech-new-book/1.0 (+https://alexanderlee.tech)';

const isbnArgument = Argument.String('isbn').pipe(
  Argument.withDescription('ISBN-10 or ISBN-13 of the edition you read.'),
  Argument.withFallbackPrompt(Prompt.String({ message: 'ISBN' })),
);
const refreshFlag = Flag.Boolean('refresh').pipe(
  Flag.withDescription('Re-fetch the book block of an existing entry, leaving everything else in the file untouched.'),
  Flag.withDefault(false),
);
const uploadFlag = Flag.Boolean('upload').pipe(
  Flag.withDescription('Upload covers to R2 (default). --no-upload only saves them to .covers-cache/ for the dev server.'),
  Flag.withDefault(true),
);
const coverFlag = Flag.String('cover').pipe(
  Flag.withDescription('Use this image file or URL as the cover, when the sources have none or the wrong one.'),
  Flag.withDefault(''),
);

// Network --------------------------------------------------------------------

async function getJson<T>(url: string): Promise<T | undefined> {
  const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' } });
  if (response.status === 404) return undefined;
  if (!response.ok) throw new Error(`${response.status} ${response.statusText} from ${new URL(url).host}`);
  return (await response.json()) as T;
}

async function openLibrary(isbn: string): Promise<SourceResult | undefined> {
  const edition = await getJson<OLEdition>(`https://openlibrary.org/isbn/${isbn}.json`);
  if (!edition) return undefined;
  const workKey = edition.works?.[0]?.key;
  const work = workKey ? await getJson<OLWork>(`https://openlibrary.org${workKey}.json`) : undefined;
  const authors = await Promise.all(openLibraryAuthorKeys(edition, work)
    .map((key) => getJson<OLAuthor>(`https://openlibrary.org${key}.json`)));
  return fromOpenLibrary(edition, work, authors.filter((author): author is OLAuthor => !!author));
}

async function googleBooks(isbn: string): Promise<SourceResult | undefined> {
  const url = (path: string, params: Record<string, string>) => {
    const address = new URL(`https://www.googleapis.com/books/v1/${path}`);
    const key = process.env.GOOGLE_BOOKS_API_KEY;
    for (const [name, value] of Object.entries({ ...params, ...(key && { key }) })) address.searchParams.set(name, value);
    return address.href;
  };
  const search = await getJson<{ items?: GoogleVolume[] }>(url('volumes', { q: `isbn:${isbn}` }));
  const first = search?.items?.[0];
  if (!first?.id) return undefined;
  // Only the full volume has dimensions and the larger image links.
  const volume = await getJson<GoogleVolume>(url(`volumes/${encodeURIComponent(first.id)}`, { projection: 'full' }));
  return fromGoogleBooks(volume ?? first);
}

async function downloadCover(urls: string[]): Promise<{ url: string; image: Buffer } | undefined> {
  for (const url of urls) {
    const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT } }).catch(() => undefined);
    if (!response?.ok || !response.headers.get('content-type')?.startsWith('image/')) continue;
    const image = Buffer.from(await response.arrayBuffer());
    const { width = 0 } = await sharp(image).metadata().catch(() => ({ width: 0 }));
    // Skip placeholders and tiny thumbnails in favour of a later source.
    if (width >= 100) return { url, image };
  }
  return undefined;
}

async function chosenCover(source: string): Promise<{ url: string; image: Buffer }> {
  if (!/^https?:/.test(source)) return { url: source, image: await readFile(source) };
  const download = await downloadCover([source]);
  if (!download) throw new Error(`No usable image at ${source}`);
  return download;
}

// Covers ---------------------------------------------------------------------

interface CoverFile { name: string; type: string; body: Buffer }

async function processCover(image: Buffer) {
  const { width: originalWidth = 0, height: originalHeight = 0 } = await sharp(image).metadata();
  const largest = Math.min(originalWidth, COVER_WIDTHS.at(-1)!);
  const widths = [...new Set([...COVER_WIDTHS.filter((width) => width < largest), largest])];
  const files: CoverFile[] = [];
  for (const width of widths) {
    const resized = sharp(image).resize({ width });
    files.push({ name: `${width}.webp`, type: 'image/webp', body: await resized.clone().webp({ quality: 82 }).toBuffer() });
    files.push({ name: `${width}.avif`, type: 'image/avif', body: await resized.clone().avif({ quality: 55 }).toBuffer() });
  }
  files.push({
    name: 'og.jpg', type: 'image/jpeg',
    body: await sharp(image).resize({ width: largest }).flatten({ background: '#ffffff' }).jpeg({ quality: 82, mozjpeg: true }).toBuffer(),
  });
  const { dominant } = await sharp(image).stats();
  return {
    widths,
    width: largest,
    height: Math.round(originalHeight * largest / originalWidth),
    dominant: toHex([dominant.r, dominant.g, dominant.b]),
    files,
  };
}

async function saveLocally(key: string, files: CoverFile[]) {
  const directory = join(CACHE, key);
  await mkdir(directory, { recursive: true });
  await Promise.all(files.map((file) => writeFile(join(directory, file.name), file.body)));
  return directory;
}

async function uploadToR2(key: string, files: CoverFile[]) {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET } = process.env;
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET) {
    throw new Error('R2 credentials are missing. Fill in .env (see .env.example), or pass --no-upload to keep covers local.');
  }
  const { S3Client, PutObjectCommand } = await import('@aws-sdk/client-s3');
  const client = new S3Client({
    region: 'auto',
    endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
  });
  await Promise.all(files.map((file) => client.send(new PutObjectCommand({
    Bucket: R2_BUCKET,
    Key: `${key}/${file.name}`,
    Body: file.body,
    ContentType: file.type,
    // Each ISBN's covers are written once; --refresh overwrites the same names.
    CacheControl: 'public, max-age=31536000, immutable',
  }))));
  return `r2://${R2_BUCKET}/${key}/`;
}

// Files ----------------------------------------------------------------------

function slugify(text: string): string {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
}

async function bookFiles(): Promise<string[]> {
  const names = await readdir(BOOKS).catch(() => [] as string[]);
  return names.filter((name) => /\.mdx?$/.test(name)).map((name) => join(BOOKS, name));
}

async function findEntry(isbn: string): Promise<string | undefined> {
  for (const path of await bookFiles()) {
    if (isbnOf(await readFile(path, 'utf8')) === isbn) return path;
  }
  return undefined;
}

async function freePath(title: string, author: string | undefined): Promise<string> {
  const taken = new Set((await bookFiles()).map((path) => path.replace(/\.mdx?$/, '')));
  const base = slugify(title) || 'book';
  const candidates = [base, author ? `${base}-${slugify(author.split(' ').at(-1)!)}` : base];
  for (let n = 2; ; n++) {
    const slug = candidates.shift() ?? `${base}-${n}`;
    if (!taken.has(join(BOOKS, slug))) return join(BOOKS, `${slug}.md`);
  }
}

function today(): string {
  const now = new Date();
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
}

// Command --------------------------------------------------------------------

async function run(input: string, refresh: boolean, upload: boolean, coverSource: string): Promise<string[]> {
  const report: string[] = [];
  const isbn = normaliseIsbn(input);
  if (!isbn) throw new Error(`Not a valid ISBN-10 or ISBN-13: ${input.trim() || '(empty)'}`);

  const existing = await findEntry(isbn);
  if (existing && !refresh) throw new Error(`An entry for ${isbn} already exists: ${existing}`);
  if (!existing && refresh) throw new Error(`No entry for ${isbn} to refresh.`);

  const results: SourceResult[] = [];
  for (const [name, source] of [['Open Library', openLibrary], ['Google Books', googleBooks]] as const) {
    try {
      const result = await source(isbn);
      if (result) results.push(result);
      else report.push(`${name}: no record for ${isbn}`);
    } catch (error) {
      report.push(`${name}: skipped (${error instanceof Error ? error.message : String(error)})`);
    }
  }
  const merged = mergeSources(results);
  const { facts } = merged;
  if (!facts.title) throw new Error(`No source has a record for ISBN ${isbn}.\n${report.join('\n')}`);

  const key = `covers/${isbn}`;
  const download = coverSource ? await chosenCover(coverSource) : await downloadCover(merged.covers);
  let cover: BookBlock['cover'];
  let colours: { spineColour: string; spineText: string };
  if (download) {
    const processed = await processCover(download.image);
    cover = { key, width: processed.width, height: processed.height, widths: processed.widths };
    colours = spineColours(processed.dominant);
    report.push(`Cover: ${download.url} (${processed.widths.join(', ')}px, dominant ${processed.dominant})`);
    report.push(`  saved to ${await saveLocally(key, processed.files)}/`);
    report.push(upload ? `  uploaded to ${await uploadToR2(key, processed.files)}` : '  not uploaded (--no-upload)');
  } else {
    colours = spineColours(clothColour(isbn));
    report.push('Cover: none found; the spine uses a cloth colour and the page a typeset cover.');
  }

  const book: BookBlock = {
    isbn,
    title: facts.title,
    ...(facts.subtitle && { subtitle: facts.subtitle }),
    authors: facts.authors ?? [],
    ...(facts.publisher && { publisher: facts.publisher }),
    ...(facts.year && { year: facts.year }),
    ...(facts.pages && { pages: facts.pages }),
    ...(facts.dimensions && { dimensions: facts.dimensions }),
    ...(cover && { cover }),
    ...colours,
    source: { from: merged.from, fetched: today() },
  };

  let path: string;
  if (existing) {
    path = existing;
    await writeFile(path, replaceBookBlock(await readFile(path, 'utf8'), book));
    report.unshift(`Refreshed the book block of ${path}`);
  } else {
    path = await freePath(facts.title, facts.authors?.[0]);
    await mkdir(BOOKS, { recursive: true });
    // Exclusive creation protects against concurrent runs.
    await writeFile(path, renderBookFile(book, { createdDate: today(), read: quarterOf(new Date()) }), { flag: 'wx' });
    report.unshift(`Created ${path} (draft)`);
  }

  for (const [field, source] of Object.entries(merged.origin)) report.push(`  ${field}: ${source}`);
  const missing = missingFields(facts);
  if (missing.length) report.push(`Empty: ${missing.join(', ')}. Fill these in by hand if you know them.`);
  if (!facts.authors) report.push('Authors are required: add them to the book block before the site will build.');
  return report;
}

const command = Command.make('new:book', { isbn: isbnArgument, refresh: refreshFlag, upload: uploadFlag, cover: coverFlag },
  ({ isbn, refresh, upload, cover }) => Effect.tryPromise({
    try: () => run(isbn, refresh, upload, cover),
    catch: (error) => error instanceof Error ? error : new Error(String(error)),
  }).pipe(
    Effect.flatMap((lines) => Console.log(lines.join('\n'))),
    Effect.mapError((error) => new CliError.UserError({ cause: error, userMessage: error.message })),
  ),
).pipe(Command.withDescription('Shelve a book from its ISBN: fetch its details and cover once.'));

command.pipe(
  Command.run({ version: '0.0.1' }),
  Effect.provide(NodeServices.layer),
  NodeRuntime.runMain({ disableErrorReporting: true }),
);
