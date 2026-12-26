import { flight, type Box } from './flight';

/*
 * The first visit opens on a title page. When the visitor first scrolls, taps or
 * presses a key, the crest and name fly into the header while the contents rise
 * to take their place.
 *
 * An inline script in the home page decides whether to play this before the
 * first paint, by setting `data-intro` on the root. Everything here is a
 * transform or opacity on top of the finished layout, so removing the attribute
 * leaves the page exactly where the animation ended.
 */

const FLIGHT_MS = 700;
const EASE_IN_OUT = 'cubic-bezier(0.645, 0.045, 0.355, 1)';

async function visible() {
  while (document.hidden) {
    await new Promise((resolve) => document.addEventListener('visibilitychange', resolve, { once: true }));
  }
}

const SCROLL_KEYS = new Set([' ', 'PageDown', 'PageUp', 'ArrowDown', 'ArrowUp', 'Home', 'End']);
const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock']);

const onLink = (event: Event) => event.target instanceof Element && !!event.target.closest('a[href]');

/**
 * Calls `start` on the visitor's first interaction, until `signal` aborts.
 *
 * That first scroll is spent on the intro. The contents are already rising by the
 * height of the title page, so scrolling as well would carry them, and the header
 * the title is flying to, off the top. Following a link leaves the title page as
 * it is, so nothing moves under the pointer.
 */
function onInteraction(start: () => void, signal: AbortSignal) {
  const holdScroll = (event: Event) => {
    if (event.cancelable) event.preventDefault();
    start();
  };
  const options = { signal, passive: false };
  addEventListener('wheel', (event) => {
    // A pinch on a trackpad arrives as a wheel with ctrlKey, and should still zoom.
    if (!event.ctrlKey) holdScroll(event);
  }, options);
  addEventListener('touchmove', (event) => {
    if (event.touches.length === 1) holdScroll(event);
  }, options);
  addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey || MODIFIER_KEYS.has(event.key)) return;
    if (event.key === 'Enter' && onLink(event)) return;
    if (SCROLL_KEYS.has(event.key)) holdScroll(event);
    else start();
  }, options);
  addEventListener('click', (event) => {
    if (!onLink(event)) start();
  }, options);
  // Dragging the scrollbar, which cannot be held.
  addEventListener('scroll', start, options);
}

function remember() {
  try {
    localStorage.setItem('intro-seen', '1');
  } catch {
    // Storage is full or blocked, so the intro may play again.
  }
}

async function fly(root: HTMLElement) {
  const find = (selector: string) => document.querySelector<HTMLElement>(selector);
  const crest = find('.title-page .crest');
  const name = find('.title-page .title-name');
  const ornament = find('.title-page .fleurons');
  const mark = find('header .brand-mark');
  const label = find('header .brand-name');
  const rising = [find('main .spread'), find('body > footer')];
  if (!crest || !name || !ornament || !mark || !label || !rising[0] || !rising[1]) return;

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
  visible().then(remember);
  const listening = new AbortController();
  let started = false;
  onInteraction(() => {
    if (started) return;
    started = true;
    // Keep listening until it lands, so scrolling stays held on the way.
    fly(root).finally(() => {
      delete root.dataset.intro;
      listening.abort();
    });
  }, listening.signal);
  // The visitor followed a link, so this page and its title are gone.
  document.addEventListener('astro:before-swap', () => listening.abort(), { once: true, signal: listening.signal });
}
