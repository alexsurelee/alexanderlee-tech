export interface Box { left: number; top: number; width: number; height: number }

/**
 * The transform that lays an element at `from` over the box `to`. It scales
 * evenly by width and lines up the centres, so text is never stretched. The
 * element must keep the default transform origin, its own centre.
 */
export function flight(from: Box, to: Box): string {
  const x = to.left + to.width / 2 - (from.left + from.width / 2);
  const y = to.top + to.height / 2 - (from.top + from.height / 2);
  return `translate(${x.toFixed(3)}px, ${y.toFixed(3)}px) scale(${(to.width / from.width).toFixed(5)})`;
}
