/**
 * Writes review files. The book block is plain YAML that the script owns;
 * everything after it belongs to the reviewer and is never rewritten.
 */
import { parse, stringify } from 'yaml';
import type { Book } from './review';

export type BookBlock = Omit<Book, 'source'> & { source: { from: string[]; fetched: string } };

export function renderBookBlock(book: BookBlock): string {
  return stringify({ book }, { lineWidth: 0 }).trimEnd();
}

export function renderReviewFile(book: BookBlock, options: { createdDate: string; read: string }): string {
  return [
    '---',
    renderBookBlock(book),
    `read: "${options.read}" # year and quarter you finished it`,
    'format: print # print | ebook | audio',
    '# rating: 4.5 # out of 5, in half stars; required to publish',
    'verdict: "" # one line; required to publish',
    '# links:',
    '#   storygraph: "" # UUID from app.thestorygraph.com/books/<uuid>',
    'status: draft',
    `createdDate: "${options.createdDate}"`,
    `# updatedDate: "${options.createdDate}"`,
    '---',
    '',
    '',
  ].join('\n');
}

/** Replaces only the `book:` block of a review's frontmatter. */
export function replaceBookBlock(file: string, book: BookBlock): string {
  const match = file.match(/^---\n([\s\S]*?)\n---(\n|$)/);
  if (!match) throw new Error('The review has no frontmatter.');
  const lines = match[1].split('\n');
  const start = lines.findIndex((line) => /^book:\s*$/.test(line));
  if (start === -1) throw new Error('The review has no book block.');
  let end = start + 1;
  // The block runs until the next line that starts at the left margin.
  while (end < lines.length && (lines[end] === '' || /^\s/.test(lines[end]))) end++;
  lines.splice(start, end - start, renderBookBlock(book));
  return `---\n${lines.join('\n')}\n---${match[2]}${file.slice(match[0].length)}`;
}

/** The ISBN in a review file's book block, if it has one. */
export function isbnOf(file: string): string | undefined {
  const match = file.match(/^---\n([\s\S]*?)\n---/);
  const isbn = match ? (parse(match[1]) as { book?: { isbn?: unknown } } | null)?.book?.isbn : undefined;
  return isbn === undefined || isbn === null ? undefined : String(isbn);
}
