import { getCollection, type CollectionEntry } from 'astro:content';
import { assertOneReviewPerBook, isPublishedReview, shelfOrder, type PublishedReview } from './review';

export type ReviewEntry = CollectionEntry<'reviews'>;
export type PublishedReviewEntry = ReviewEntry & { data: PublishedReview };

async function allReviews(): Promise<ReviewEntry[]> {
  const reviews = await getCollection('reviews');
  assertOneReviewPerBook(reviews);
  return reviews;
}

// RSS and production pages always use this publication boundary.
export async function getPublishedReviews(): Promise<PublishedReviewEntry[]> {
  return shelfOrder((await allReviews()).filter(isPublishedReview));
}

// Only the development server includes drafts, in shelf order.
export async function getVisibleReviews(): Promise<ReviewEntry[]> {
  if (!import.meta.env.DEV) return getPublishedReviews();
  return shelfOrder(await allReviews());
}
