import { getCollection, type CollectionEntry } from 'astro:content';
import { assertOneEntryPerBook, isPublishedEntry, isReviewed, shelfOrder, type PublishedEntry } from './entry';

export type BookEntry = CollectionEntry<'books'>;
export type PublishedBookEntry = BookEntry & { data: PublishedEntry };

async function allBooks(): Promise<BookEntry[]> {
  const entries = await getCollection('books');
  assertOneEntryPerBook(entries);
  return entries;
}

// Production pages and RSS always use this publication boundary.
export async function getPublishedBooks(): Promise<PublishedBookEntry[]> {
  return shelfOrder((await allBooks()).filter(isPublishedEntry));
}

// RSS carries reviews, not books that were only read.
export async function getPublishedReviews() {
  return (await getPublishedBooks()).flatMap(({ id, data }) => isReviewed(data) ? [{ id, data }] : []);
}

// Only the development server includes drafts, in shelf order.
export async function getVisibleBooks(): Promise<BookEntry[]> {
  if (!import.meta.env.DEV) return getPublishedBooks();
  return shelfOrder(await allBooks());
}
