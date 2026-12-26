import { flight, type Box } from './flight';

/*
 * The first visit opens on a title page, then the crest and name fly into the
 * header while the contents rise to take their place.
 *
 * An inline script in the home page decides whether to play this before the
 * first paint, by setting `data-intro` on the root. Everything here is a
 * transform or opacity on top of the finished layout, so removing the attribute
 * leaves the page exactly where the animation ended.
 */

const HOLD_MS = 900;
const FLIGHT_MS = 700;
/** Start anyway if the font or the crest is slow to arrive. */
const LOAD_LIMIT_MS = 2000;
const EASE_IN_OUT = 'cubic-bezier(0.645, 0.045, 0.355, 1)';

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function visible() {
  while (document.hidden) {
    await new Promise((resolve) => document.addEventListener('visibilitychange', resolve, { once: true }));
  }
}

/** Resolves when the visitor scrolls or types, so the title never holds them up. */
function impatience(signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    for (const type of ['wheel', 'touchmove', 'scroll', 'keydown']) {
      addEventListener(type, () => resolve(), { once: true, passive: true, signal });
    }
  });
}

function remember() {
  try {
    localStorage.setItem('intro-seen', '1');
  } catch {
    // Storage is full or blocked, so the intro may play again.
  }
}

async function play(root: HTMLElement) {
  const find = (selector: string) => document.querySelector<HTMLElement>(selector);
  const crest = find('.title-page .crest');
  const name = find('.title-page .title-name');
  const ornament = find('.title-page .fleurons');
  const mark = find('header .brand-mark');
  const label = find('header .brand-name');
  const rising = [find('main .spread'), find('body > footer')];
  if (!crest || !name || !ornament || !mark || !label || !rising[0] || !rising[1]) return;

  const image = new Image();
  image.src = crest.dataset.src ?? '';
  await Promise.race([
    Promise.allSettled([document.fonts.load('700 1em "Charter Header"'), document.fonts.ready, image.decode()]),
    wait(LOAD_LIMIT_MS),
  ]);
  await visible();
  remember();

  const listening = new AbortController();
  await Promise.race([wait(HOLD_MS), impatience(listening.signal)]);
  listening.abort();
  // The visitor followed a link and the router has replaced this page.
  if (!crest.isConnected) return;

  const timing: KeyframeAnimationOptions = { duration: FLIGHT_MS, easing: EASE_IN_OUT, fill: 'both' };
  const pairs: Array<[HTMLElement, HTMLElement]> = [[crest, mark], [name, label]];
  const boxes = pairs.map(([large, small]): [Box, Box] => [large.getBoundingClientRect(), small.getBoundingClientRect()]);
  const drop = getComputedStyle(rising[0]).transform;

  const animations = pairs.flatMap(([large, small], index) => {
    const [from, to] = boxes[index]!;
    // The two drawings differ slightly, so one takes over from the other on the
    // way. The arriving one is solid before the leaving one fades.
    return [
      large.animate({ transform: ['none', flight(from, to)] }, timing),
      large.animate({ opacity: [1, 1, 0, 0], offset: [0, 0.55, 0.8, 1] }, timing),
      small.animate({ transform: [flight(to, from), 'none'] }, timing),
      small.animate({ opacity: [0, 0, 1, 1], offset: [0, 0.35, 0.6, 1] }, timing),
    ];
  });
  for (const element of rising) {
    animations.push(element!.animate({ transform: [drop, 'none'] }, timing));
  }
  animations.push(ornament.animate({ opacity: [1, 0] }, { duration: 180, easing: 'ease', fill: 'both' }));

  await Promise.allSettled(animations.map((animation) => animation.finished));
  delete root.dataset.intro;
  animations.forEach((animation) => animation.cancel());
}

const root = document.documentElement;
if ('intro' in root.dataset) {
  play(root).finally(() => delete root.dataset.intro);
}
