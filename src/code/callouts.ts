// Book-style code callouts: a trailing comment such as `// <1>` or `# <2>`
// marks a line, and the ordered list after the fence explains each mark.
const CALLOUT =
  /\s*(?:(?:\/\/|#|--|;)\s*<(\d+)>|\/\*\s*<(\d+)>\s*\*\/|<!--\s*<(\d+)>\s*-->)\s*$/;

export function parseCallout(text: string): { text: string; callout?: number } {
  const match = CALLOUT.exec(text);
  if (!match) return { text };
  return {
    text: text.slice(0, match.index),
    callout: Number(match[1] ?? match[2] ?? match[3]),
  };
}

export function hasCallouts(source: string): boolean {
  return source.split("\n").some((line) => CALLOUT.test(line));
}

/** Dingbat numerals ❶–❿ match the explanation list; larger numbers fall back. */
export function calloutGlyph(n: number): string {
  return n >= 1 && n <= 10 ? String.fromCodePoint(0x2775 + n) : `(${n})`;
}
