export interface ShareImage {
  src: string;
  width: number;
  height: number;
  alt?: string;
}

const CARD = { width: 1200, height: 630 } as const;

/** The largest 1200 × 630 crop of an image, scaled down rather than enlarging a small original. */
export function shareSize(original: { width: number; height: number }): { width: number; height: number } {
  const scale = Math.min(1, original.width / CARD.width, original.height / CARD.height);
  return { width: Math.round(CARD.width * scale), height: Math.round(CARD.height * scale) };
}

/** Wide cards crop portrait images, such as book covers, top and bottom; the small card crops far less. */
export function twitterCard(image: { width: number; height: number }): 'summary' | 'summary_large_image' {
  return image.width > image.height ? 'summary_large_image' : 'summary';
}
