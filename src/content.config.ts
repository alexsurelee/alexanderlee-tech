import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { blogPostSchema } from './blog/post';
import { bookEntrySchema } from './books/entry';

const blog = defineCollection({
  loader: glob({ base: './src/content/blog', pattern: '**/*.{md,mdx}' }),
  schema: ({ image }) => blogPostSchema.and(z.object({
    heroImage: image().optional(),
  })),
});

// One file per book, named by slug. `pnpm new:review <isbn>` creates them.
const books = defineCollection({
  loader: glob({ base: './src/content/books', pattern: '**/*.{md,mdx}' }),
  schema: bookEntrySchema,
});

export const collections = { blog, books };
