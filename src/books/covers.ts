import type { Book } from './review';

type Cover = NonNullable<Book['cover']>;

/** Uploaded cover widths. Smaller originals are uploaded at their own width instead. */
export const COVER_WIDTHS = [200, 400, 800] as const;

export function coverUrl(base: string, cover: Pick<Cover, 'key'>, file: string): string {
  return `${base.replace(/\/$/, '')}/${cover.key}/${file}`;
}

export function coverSrcset(base: string, cover: Cover, format: 'webp' | 'avif'): string {
  return cover.widths.map((width) => `${coverUrl(base, cover, `${width}.${format}`)} ${width}w`).join(', ');
}

/** The largest WebP, used as the fallback src. */
export function coverSrc(base: string, cover: Cover): string {
  return coverUrl(base, cover, `${cover.widths.at(-1)}.webp`);
}

/** A JPEG for Open Graph, which not every consumer reads as WebP. */
export function coverOgImage(base: string, cover: Cover) {
  const width = cover.widths.at(-1)!;
  return { src: coverUrl(base, cover, 'og.jpg'), width, height: Math.round(width * cover.height / cover.width) };
}
