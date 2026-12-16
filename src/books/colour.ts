/**
 * Spine colours. The spine takes the cover's dominant colour and the text
 * colour that reads best on it, adjusting the spine until the pair meets
 * WCAG's 4.5:1 contrast for normal text.
 */

export type Rgb = [number, number, number];

export const SPINE_TEXT_LIGHT = '#faf6ee';
export const SPINE_TEXT_DARK = '#292820';
export const MIN_CONTRAST = 4.5;

/** Cloth colours for books without a cover, picked by ISBN. */
export const CLOTH_COLOURS = ['#7a2e26', '#2f4a3a', '#283f5c', '#6b4a2b', '#4a3b58', '#8a6d2f', '#3b4d4f', '#5c2f3f'] as const;

export function parseHex(hex: string): Rgb {
  const match = hex.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (!match) throw new Error(`Not a six-digit hex colour: ${hex}`);
  return [parseInt(match[1], 16), parseInt(match[2], 16), parseInt(match[3], 16)];
}

export function toHex([r, g, b]: Rgb): string {
  return '#' + [r, g, b].map((channel) => Math.round(Math.min(255, Math.max(0, channel))).toString(16).padStart(2, '0')).join('');
}

function luminance([r, g, b]: Rgb): number {
  const linear = (channel: number) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [luminance(parseHex(a)), luminance(parseHex(b))].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

function mix(from: Rgb, to: Rgb, amount: number): Rgb {
  return from.map((channel, index) => channel + (to[index] - channel) * amount) as Rgb;
}

/**
 * A spine background and text colour with at least 4.5:1 contrast. The text
 * is light or dark ink, whichever reads better; if neither passes, the
 * background is darkened (for light text) or lightened (for dark text) in
 * small steps until it does.
 */
export function spineColours(dominant: string): { spineColour: string; spineText: string } {
  const background = parseHex(dominant);
  const lightContrast = contrastRatio(dominant, SPINE_TEXT_LIGHT);
  const darkContrast = contrastRatio(dominant, SPINE_TEXT_DARK);
  const spineText = lightContrast >= darkContrast ? SPINE_TEXT_LIGHT : SPINE_TEXT_DARK;
  const towards: Rgb = spineText === SPINE_TEXT_LIGHT ? [0, 0, 0] : [255, 255, 255];
  for (let step = 0; step <= 20; step++) {
    const candidate = toHex(mix(background, towards, step * 0.05));
    if (contrastRatio(candidate, spineText) >= MIN_CONTRAST) return { spineColour: candidate, spineText };
  }
  return { spineColour: toHex(towards), spineText };
}

/** A stable cloth colour for a book with no cover. */
export function clothColour(isbn: string): string {
  const hash = [...isbn].reduce((total, digit) => (total * 31 + digit.charCodeAt(0)) >>> 0, 7);
  return CLOTH_COLOURS[hash % CLOTH_COLOURS.length];
}
