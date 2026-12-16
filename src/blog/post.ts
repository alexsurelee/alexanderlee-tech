import { z } from 'astro/zod';

// Reject absent/null dates rather than coercing them to an epoch timestamp.
export const date = z.union([z.string().min(1), z.date()]).pipe(z.coerce.date());

interface Dated {
  status: 'draft' | 'published';
  createdDate: Date;
  publishedDate?: Date;
  updatedDate?: Date;
}

/**
 * The draft/published states shared by every collection with publication
 * dates. `shape` adds the collection's own fields to both states.
 */
export function publicationSchema<Shape extends z.ZodRawShape>(shape: Shape) {
  const dates = { createdDate: date, updatedDate: date.optional() };
  return z.discriminatedUnion('status', [
    z.object({
      ...shape,
      ...dates,
      status: z.literal('draft'),
      publishedDate: z.never().optional(),
    }),
    z.object({
      ...shape,
      ...dates,
      status: z.literal('published'),
      publishedDate: date,
    }),
  ]).superRefine((value, context) => {
    // Generic shapes hide the shared fields from TypeScript; both states have them.
    const entry = value as unknown as Dated;
    if (entry.status === 'published' && entry.publishedDate! < entry.createdDate) {
      context.addIssue({
        code: 'custom', path: ['publishedDate'],
        message: 'Publication cannot precede creation.',
      });
    }
    const latest = entry.status === 'published' ? entry.publishedDate! : entry.createdDate;
    if (entry.updatedDate && entry.updatedDate < latest) {
      context.addIssue({
        code: 'custom', path: ['updatedDate'],
        message: 'An update cannot precede creation or publication.',
      });
    }
  });
}

export const blogPostSchema = publicationSchema({
  title: z.string(),
  description: z.string(),
});

export type BlogPost = z.infer<typeof blogPostSchema>;
export type DraftBlogPost = Extract<BlogPost, { status: 'draft' }>;
export type PublishedBlogPost = Extract<BlogPost, { status: 'published' }>;

export function isPublishedPost<T extends { data: BlogPost }>(
  post: T,
): post is T & { data: PublishedBlogPost } {
  return post.data.status === 'published';
}
