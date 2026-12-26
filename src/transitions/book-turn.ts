export interface Box { left: number; top: number; width: number; height: number }

const STEPS = 24;
/** Distance from the reader to the book, in pixels. Lower exaggerates the depth. */
const PERSPECTIVE = 1400;

const lerp = (from: number, to: number, t: number) => from + (to - from) * t;
const px = (value: number) => `${value.toFixed(3)}px`;

/**
 * Turns a book from its spine to its cover, as one solid object.
 *
 * The spine and cover are two faces that meet at a hinge, the book's near edge.
 * As the book turns through 90 degrees the spine narrows to nothing on the left
 * of the hinge while the cover opens on its right. The vanishing point sits on
 * the hinge, so each face is exactly edge-on, and invisible, at its end.
 *
 * `anchor` is the box both faces are positioned from (the arriving element's).
 * The faces must keep their own size and have their transform origin at 0 0.
 * Frames run from spine to cover; play them in reverse to shelve the book.
 */
export function bookTurn(spine: Box, cover: Box, anchor: Box): { spine: string[]; cover: string[] } {
  const frames = { spine: [] as string[], cover: [] as string[] };
  for (let step = 0; step <= STEPS; step++) {
    const t = step / STEPS;
    const turned = t * 90;
    const height = lerp(spine.height, cover.height, t);
    const spineScale = height / spine.height;
    const coverScale = height / cover.height;
    const spineWidth = spine.width * spineScale * Math.cos(turned * Math.PI / 180);
    const x = lerp(spine.left, cover.left, t) + spineWidth - anchor.left;
    const y = lerp(spine.top, cover.top, t) + height / 2 - anchor.top;
    const hinge = `translate(${px(x)}, ${px(y)}) perspective(${PERSPECTIVE}px)`;
    frames.spine.push(`${hinge} rotateY(${-turned}deg) scale(${spineScale.toFixed(5)}) translate(${px(-spine.width)}, ${px(-spine.height / 2)})`);
    frames.cover.push(`${hinge} rotateY(${90 - turned}deg) scale(${coverScale.toFixed(5)}) translate(0px, ${px(-cover.height / 2)})`);
  }
  return frames;
}
