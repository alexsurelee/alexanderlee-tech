import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parse } from 'yaml';
import { CLOTH_COLOURS, clothColour, contrastRatio, MIN_CONTRAST, spineColours } from '../src/books/colour.ts';
import { coverOgImage, coverSrcset } from '../src/books/covers.ts';
import { isbnOf, renderBookFile, replaceBookBlock, type BookBlock } from '../src/books/frontmatter.ts';
import { isValidIsbn13, normaliseIsbn, toIsbn10 } from '../src/books/isbn.ts';
import { bookLinks, type BookLinkConfig } from '../src/books/links.ts';
import { assertOneEntryPerBook, bookEntrySchema, isReviewed, quarterOf, readLabel, readPhrase, shelfOrder, spineAuthors, spineSize } from '../src/books/entry.ts';
import {
  fromGoogleBooks, fromOpenLibrary, mergeSources, missingFields, openLibraryAuthorKeys, parseDimensions,
  type GoogleVolume, type OLAuthor, type OLEdition, type OLWork,
} from '../src/books/sources.ts';

const fixture = <T>(name: string): T =>
  JSON.parse(readFileSync(new URL(`./fixtures/books/${name}.json`, import.meta.url), 'utf8')) as T;

// ISBN -----------------------------------------------------------------------

test('validates ISBN-13 checksums and prefixes', () => {
  assert.equal(isValidIsbn13('9780593135204'), true);
  assert.equal(isValidIsbn13('978-0-593-13520-4'), true);
  assert.equal(isValidIsbn13('9780593135205'), false, 'wrong check digit');
  assert.equal(isValidIsbn13('9770593135204'), false, 'not a 978/979 prefix');
  assert.equal(isValidIsbn13('978059313520'), false, 'too short');
});

test('normalises ISBN-10 and hyphenated input to ISBN-13', () => {
  assert.equal(normaliseIsbn('1801813787'), '9781801813785');
  assert.equal(normaliseIsbn('0-8044-2957-X'), '9780804429573');
  assert.equal(normaliseIsbn('080442957x'), '9780804429573');
  assert.equal(normaliseIsbn(' 978-1-526-62242-6 '), '9781526622426');
  for (const input of ['', '123', '1801813788', 'abcdefghij', '97815266224266']) {
    assert.equal(normaliseIsbn(input), undefined, input);
  }
});

test('converts 978 ISBNs back to ISBN-10, and not 979 ones', () => {
  assert.equal(toIsbn10('9781801813785'), '1801813787');
  assert.equal(toIsbn10('9780804429573'), '080442957X');
  assert.equal(toIsbn10('9791032305690'), undefined);
});

// Sources --------------------------------------------------------------------

test('reads an Open Library edition, work and authors', () => {
  const edition = fixture<OLEdition>('openlibrary-edition-9780593135204');
  const work = fixture<OLWork>('openlibrary-work-OL21745884W');
  assert.deepEqual(openLibraryAuthorKeys(edition, work), ['/authors/OL7234434A']);
  const result = fromOpenLibrary(edition, work, [fixture<OLAuthor>('openlibrary-author-OL7234434A')]);
  assert.deepEqual(result.facts, {
    title: 'Project Hail Mary',
    subtitle: undefined,
    authors: ['Andy Weir'],
    publisher: 'Ballantine Books',
    year: 2021,
    pages: 496,
    dimensions: { height: 24.2, width: 16.2 },
  });
  assert.equal(result.covers[0], 'https://covers.openlibrary.org/b/id/12455001-L.jpg?default=false');
  assert.ok(result.covers.every((url) => !url.includes('/-1-')), 'drops the -1 placeholder cover id');
});

test('falls back to work authors and splits subtitles folded into titles', () => {
  const work = fixture<OLWork>('openlibrary-work-OL36653530W');
  const edition = { ...fixture<OLEdition>('openlibrary-edition-9781801813785'), authors: undefined };
  assert.deepEqual(openLibraryAuthorKeys(edition, work), ['/authors/OL13170537A']);
  const folded = fromOpenLibrary({ title: 'Designing Data-Intensive Applications: The Big Ideas' }, undefined, []);
  assert.equal(folded.facts.title, 'Designing Data-Intensive Applications');
  assert.equal(folded.facts.subtitle, 'The Big Ideas');
  assert.equal(folded.facts.authors, undefined);
});

test('reads a Google Books volume, preferring large covers without the page curl', () => {
  const result = fromGoogleBooks(fixture<GoogleVolume>('googlebooks-volume-9781801813785'));
  assert.equal(result.facts.pages, 298);
  assert.deepEqual(result.facts.dimensions, { height: 23.5, width: 19.1 });
  assert.equal(result.facts.year, 2023);
  assert.match(result.covers[0], /^https:\/\/books\.google\.com\/.*zoom=3/);
  assert.ok(result.covers.every((url) => !url.includes('edge=curl')));
});

test('merges sources field by field, Open Library first', () => {
  const openLibrary = fromOpenLibrary(fixture<OLEdition>('openlibrary-edition-9781801813785'),
    fixture<OLWork>('openlibrary-work-OL36653530W'), [{ name: 'Vladimir Dementyev' }]);
  const google = fromGoogleBooks(fixture<GoogleVolume>('googlebooks-volume-9781801813785'));
  const merged = mergeSources([openLibrary, google]);
  assert.equal(merged.facts.subtitle, 'Discover Practical Design Patterns for Maintainable Web Applications');
  assert.equal(merged.origin.subtitle, 'openlibrary');
  assert.equal(merged.facts.publisher, 'Packt Publishing, Limited');
  assert.equal(merged.facts.pages, 298);
  assert.equal(merged.origin.pages, 'googlebooks');
  assert.deepEqual(merged.facts.dimensions, { height: 23.5, width: 19.1 });
  assert.deepEqual(merged.from, ['openlibrary', 'googlebooks']);
  assert.deepEqual(merged.covers, google.covers, 'Open Library has no cover for this edition');
  assert.deepEqual(missingFields(merged.facts), []);
  assert.deepEqual(mergeSources([openLibrary]).from, ['openlibrary']);
  assert.deepEqual(missingFields(openLibrary.facts), ['pages', 'dimensions']);
});

test('parses physical dimensions in centimetres or inches', () => {
  assert.deepEqual(parseDimensions('24.2 x 16.2 x 3.9 centimeters'), { height: 24.2, width: 16.2 });
  assert.deepEqual(parseDimensions('9 x 6 x 1 inches'), { height: 22.9, width: 15.2 });
  assert.deepEqual(parseDimensions('20 x 13 cm'), { height: 20, width: 13 });
  assert.equal(parseDimensions('large'), undefined);
  assert.equal(parseDimensions(undefined), undefined);
});

// Colour ---------------------------------------------------------------------

test('spine colours always meet 4.5:1 contrast', () => {
  for (const dominant of ['#080808', '#ffffff', '#777777', '#7f7f7f', '#e0b000', '#3366cc', '#ff0000', '#00ff00', ...CLOTH_COLOURS]) {
    const { spineColour, spineText } = spineColours(dominant);
    assert.ok(contrastRatio(spineColour, spineText) >= MIN_CONTRAST, `${dominant} → ${spineColour}/${spineText}`);
  }
  assert.deepEqual(spineColours('#080808'), { spineColour: '#080808', spineText: '#faf6ee' }, 'keeps colours that already pass');
  assert.equal(spineColours('#ffffff').spineText, '#292820');
});

test('computes WCAG contrast ratios', () => {
  assert.equal(Math.round(contrastRatio('#000000', '#ffffff')), 21);
  assert.equal(contrastRatio('#123456', '#123456'), 1);
});

test('picks a stable cloth colour for coverless books', () => {
  assert.equal(clothColour('9781801813785'), clothColour('9781801813785'));
  assert.ok((CLOTH_COLOURS as readonly string[]).includes(clothColour('9780000000002')));
});

// Book files -------------------------------------------------------------------

const book: BookBlock = {
  isbn: '9781526622426', title: 'Piranesi', authors: ['Susanna Clarke'], pages: 272,
  cover: { key: 'covers/9781526622426', width: 323, height: 500, widths: [200, 323] },
  spineColour: '#080808', spineText: '#faf6ee', source: { from: ['openlibrary'], fetched: '2026-12-16' },
};

function frontmatter(file: string) {
  return parse(file.match(/^---\n([\s\S]*?)\n---/)![1]);
}

test('writes a draft review that the collection schema accepts', () => {
  const file = renderBookFile(book, { createdDate: '2026-12-16', read: '2026-Q4' });
  const data = frontmatter(file);
  assert.equal(data.book.isbn, '9781526622426', 'ISBNs stay strings');
  assert.equal(isbnOf(file), '9781526622426');
  const review = bookEntrySchema.parse(data);
  assert.equal(review.status, 'draft');
  assert.equal(review.read, '2026-Q4');
});

test('a new book publishes as just read by changing its status and date alone', () => {
  const file = renderBookFile(book, { createdDate: '2026-12-16', read: '2026-Q4' })
    .replace('status: draft', 'status: published').replace('# publishedDate:', 'publishedDate:');
  const entry = bookEntrySchema.parse(frontmatter(file));
  assert.equal(entry.status, 'published');
  assert.equal(isReviewed(entry), false);
});

test('refreshing replaces only the book block', () => {
  const original = renderBookFile(book, { createdDate: '2026-12-16', read: '2026-Q4' })
    .replace('# verdict: ""', 'verdict: "Strange and lovely."')
    + 'The body stays.\n\n## So does this\n';
  const refreshed = replaceBookBlock(original, { ...book, pages: 288, subtitle: 'A novel' });
  const data = frontmatter(refreshed);
  assert.equal(data.book.pages, 288);
  assert.equal(data.book.subtitle, 'A novel');
  assert.equal(data.verdict, 'Strange and lovely.');
  assert.equal(refreshed.split('\n---\n')[1], original.split('\n---\n')[1], 'body untouched');
  assert.equal(refreshed.replace(/^book:[\s\S]*?\nread:/m, 'read:'), original.replace(/^book:[\s\S]*?\nread:/m, 'read:'));
  assert.throws(() => replaceBookBlock('no frontmatter', book), /frontmatter/);
});

// Schema and shelf -------------------------------------------------------------

const review = {
  book: { ...book, source: { from: ['openlibrary'], fetched: '2026-12-16' } },
  read: '2026-Q3', format: 'print', status: 'published', createdDate: '2026-10-01', publishedDate: '2026-10-02',
  rating: 4.5, verdict: 'Worth it.',
};

test('published books need no review, but a rating and verdict come together', () => {
  const parse = (change: object) => bookEntrySchema.safeParse({ ...review, ...change });
  const readOnly = parse({ rating: undefined, verdict: undefined });
  assert.equal(readOnly.success, true);
  assert.equal(isReviewed(readOnly.data!), false);
  assert.equal(parse({ rating: undefined, verdict: '' }).success, true, 'a blank verdict is no verdict');
  assert.equal(isReviewed(parse({}).data!), true);
  assert.deepEqual(parse({ rating: undefined }).error?.issues.map((issue) => issue.path), [['rating']]);
  for (const verdict of [undefined, '', '  ']) {
    assert.deepEqual(parse({ verdict }).error?.issues.map((issue) => issue.path), [['verdict']]);
  }
  assert.equal(parse({ status: 'draft', publishedDate: undefined, verdict: undefined }).success, true, 'drafts may be half written');
});

test('a book being read is published without a review', () => {
  const parse = (change: object) => bookEntrySchema.safeParse({ ...review, read: 'reading', rating: undefined, verdict: undefined, ...change });
  assert.equal(parse({}).success, true);
  assert.equal(isReviewed(parse({}).data!), false);
  assert.deepEqual(parse({ rating: 4, verdict: 'Too soon.' }).error?.issues.map((issue) => issue.path), [['rating'], ['verdict']]);
  assert.equal(readPhrase('reading'), 'Reading now');
  assert.equal(readPhrase('2026-Q3'), 'Read in Q3 2026');
});

test('ratings are half stars to five, and entries need valid dates, formats and links', () => {
  assert.equal(bookEntrySchema.safeParse(review).success, true);
  for (const change of [{ rating: 4.3 }, { rating: 0 }, { rating: 5.5 },
    { read: '2026-Q5' }, { read: '2026' }, { format: 'scroll' }, { publishedDate: undefined }]) {
    assert.equal(bookEntrySchema.safeParse({ ...review, ...change }).success, false, JSON.stringify(change));
  }
  assert.equal(bookEntrySchema.safeParse({ ...review, book: { ...book, isbn: '9781526622427' } }).success, false);
  assert.equal(bookEntrySchema.safeParse({ ...review, links: { storygraph: 'not-a-uuid' } }).success, false);
  assert.equal(bookEntrySchema.safeParse({ ...review, links: { storygraph: '0b2a5f5e-3c2b-4f6e-9a7d-2f1e4c3b2a10' } }).success, true);
});

test('orders the shelf by books being read, read quarter, then publication', () => {
  const entry = (id: string, read: string, publishedDate?: string) =>
    ({ id, data: { read, createdDate: new Date('2026-01-01'), publishedDate: publishedDate ? new Date(publishedDate) : undefined } });
  const ordered = shelfOrder([
    entry('a', '2025-Q4', '2026-03-01'), entry('b', '2026-Q2', '2026-05-01'),
    entry('c', '2026-Q2', '2026-07-01'), entry('d', '2026-Q1'), entry('e', 'reading', '2025-01-01'),
  ]);
  assert.deepEqual(ordered.map((item) => item.id), ['e', 'c', 'b', 'd', 'a']);
  assert.equal(readLabel('2026-Q3'), 'Q3 2026');
  assert.equal(quarterOf(new Date(2026, 11, 16)), '2026-Q4');
  assert.equal(quarterOf(new Date(2026, 0, 1)), '2026-Q1');
});

test('allows one review per book', () => {
  const entry = (id: string, isbn: string) => ({ id, data: { book: { isbn } } });
  assert.doesNotThrow(() => assertOneEntryPerBook([entry('a', '1'), entry('b', '2')]));
  assert.throws(() => assertOneEntryPerBook([entry('a', '1'), entry('b', '1')]), /a and b/);
});

test('letters spines with surnames', () => {
  assert.equal(spineAuthors(['Sam Newman']), 'Newman');
  assert.equal(spineAuthors(['David Thomas', 'Andrew Hunt']), 'Thomas & Hunt');
  assert.equal(spineAuthors(['Erich Gamma', 'Richard Helm', 'John K. Ousterhout']), 'Gamma, Helm & Ousterhout');
  assert.equal(spineAuthors(['Guido van Rossum', 'Plato']), 'van Rossum & Plato');
});

test('sizes spines from page count and trim height', () => {
  assert.deepEqual(spineSize({ pages: 120 }), { width: 18, height: 88 });
  assert.deepEqual(spineSize({ pages: 900, dimensions: { height: 25, width: 16 } }), { width: 56, height: 100 });
  assert.deepEqual(spineSize({ pages: 50, dimensions: { height: 10, width: 8 } }), { width: 18, height: 78 });
  assert.deepEqual(spineSize({ pages: 2000 }).width, 56);
  assert.equal(spineSize({ pages: 510 }).width, 37);
  assert.equal(spineSize({}).width, spineSize({ pages: 320 }).width);
});

// Links and covers -------------------------------------------------------------

test('builds outbound links, with a StoryGraph book replacing its search', () => {
  const config: BookLinkConfig[] = [
    { id: 'storygraph', label: 'StoryGraph', enabled: true, href: ({ isbn13, links }) => links?.storygraph
      ? `https://app.thestorygraph.com/books/${links.storygraph}` : `https://app.thestorygraph.com/browse?search_term=${isbn13}` },
    { id: 'off', label: 'Off', enabled: false, href: () => 'https://example.com' },
    { id: 'amazon', label: 'Amazon', enabled: true, affiliate: true,
      href: ({ isbn10 }) => isbn10 && `https://www.amazon.com/dp/${isbn10}?tag=test-20` },
  ];
  assert.deepEqual(bookLinks(config, { isbn: '9781801813785' }).map((link) => link.href), [
    'https://app.thestorygraph.com/browse?search_term=9781801813785',
    'https://www.amazon.com/dp/1801813787?tag=test-20',
  ]);
  const withBook = bookLinks(config, { isbn: '9791032305690' }, { storygraph: 'abc' });
  assert.deepEqual(withBook.map((link) => link.href), ['https://app.thestorygraph.com/books/abc'], '979 ISBNs skip Amazon');
  assert.equal(bookLinks(config, { isbn: '9781801813785' })[1].affiliate, true);
});

test('builds cover srcsets over uploaded widths', () => {
  const cover = { key: 'covers/9781526622426', width: 323, height: 500, widths: [200, 323] };
  assert.equal(coverSrcset('/_covers/', cover, 'avif'),
    '/_covers/covers/9781526622426/200.avif 200w, /_covers/covers/9781526622426/323.avif 323w');
  assert.deepEqual(coverOgImage('https://covers.example', cover),
    { src: 'https://covers.example/covers/9781526622426/og.jpg', width: 323, height: 500 });
});
