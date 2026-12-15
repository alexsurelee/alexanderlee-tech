export interface ChapterLink {
  number: number;
  title: string;
  href: string;
}

export interface Chapter {
  number: number;
  readingMinutes: number;
  previous?: ChapterLink;
  next?: ChapterLink;
}

interface ChapterSource {
  id: string;
  body?: string;
  data: { title: string; publishedDate?: Date; createdDate: Date };
}

const WORDS_PER_MINUTE = 230;

/** Words a reader reads, ignoring code, link targets and Markdown syntax. */
export function readingMinutes(body = ""): number {
  const prose = body
    .replace(/^---[\s\S]*?\n---/, "")
    .replace(/```[\s\S]*?```/g, "")
    .replace(/\]\([^)]*\)/g, "]")
    .replace(/[#>*_`~[\]|-]/g, " ");
  const words = prose.match(/[\p{L}\p{N}'’]+/gu)?.length ?? 0;
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}

/**
 * Number posts like chapters, oldest first, so a post keeps its number as
 * newer ones arrive.
 */
export function chapters<T extends ChapterSource>(posts: T[]): Map<string, Chapter> {
  const ordered = [...posts].sort(
    (a, b) =>
      (a.data.publishedDate ?? a.data.createdDate).valueOf() -
      (b.data.publishedDate ?? b.data.createdDate).valueOf(),
  );
  const link = (post: T | undefined, index: number): ChapterLink | undefined =>
    post && { number: index + 1, title: post.data.title, href: `/blog/${post.id}/` };
  return new Map(
    ordered.map((post, index) => [
      post.id,
      {
        number: index + 1,
        readingMinutes: readingMinutes(post.body),
        previous: link(ordered[index - 1], index - 1),
        next: link(ordered[index + 1], index + 1),
      },
    ]),
  );
}
