import { getPublishedPosts } from '../blog/posts.server';
import { getPublishedReviews } from '../books/reviews.server';
import rss from '@astrojs/rss';
import { SITE_DESCRIPTION, SITE_TITLE } from '../consts';

export async function GET() {
	const posts = (await getPublishedPosts()).map((post) => ({
		title: post.data.title,
		description: post.data.description,
		pubDate: post.data.publishedDate,
		link: `/blog/${post.id}/`,
	}));
	const reviews = (await getPublishedReviews()).map((review) => ({
		title: `Review: ${review.data.book.title}`,
		description: review.data.verdict,
		pubDate: review.data.publishedDate,
		link: `/reviews/${review.id}/`,
	}));
	return rss({
		title: SITE_TITLE,
		description: SITE_DESCRIPTION,
		site: import.meta.env.SITE,
		items: [...posts, ...reviews].sort((a, b) => b.pubDate.valueOf() - a.pubDate.valueOf()),
	});
}
