import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { blogPostSchema } from './blog/post';
import { reviewSchema } from './books/review';

const blog = defineCollection({
  loader: glob({ base: './src/content/blog', pattern: '**/*.{md,mdx}' }),
  schema: ({ image }) => blogPostSchema.and(z.object({
    heroImage: image().optional(),
  })),
});

// One file per book, named by slug. `pnpm new:review <isbn>` creates them.
const reviews = defineCollection({
  loader: glob({ base: './src/content/reviews', pattern: '**/*.{md,mdx}' }),
  schema: reviewSchema,
});

export const collections = { blog, reviews };
