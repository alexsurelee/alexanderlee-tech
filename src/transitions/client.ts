import type { TransitionBeforePreparationEvent, TransitionBeforeSwapEvent } from 'astro:transitions/client';
import { bookTurn, type Box } from './book-turn';
import { pairFor, type Pair } from './pairs';

/*
 * Pages fade by default (see transitions.css). When two pages share something,
 * this names just that element for the length of one navigation, so the browser
 * carries it across. Naming every spine or title up front would instead lift
 * them all out of the page's fade on every navigation.
 */

const OPEN_MS = 460;
const SHELVE_MS = 380;
const EASE_IN_OUT = 'cubic-bezier(0.645, 0.045, 0.355, 1)';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

/** Undoes everything the latest navigation changed. Safe to call twice. */
let restore = () => {};

function name(element: HTMLElement, value: string, className = '') {
  element.style.setProperty('view-transition-name', value);
  if (className) element.style.setProperty('view-transition-class', className);
  return () => {
    element.style.removeProperty('view-transition-name');
    element.style.removeProperty('view-transition-class');
  };
}

/**
 * Names each word, so a title can wrap differently in the contents and the
 * heading: words travel to their new line instead of the block stretching.
 */
function nameWords(element: HTMLElement) {
  const text = element.textContent ?? '';
  let count = 0;
  element.replaceChildren(...text.split(/(\s+)/).map((part) => {
    if (!part.trim()) return part;
    const word = document.createElement('span');
    word.textContent = part;
    name(word, `title-word-${count++}`, 'title-word');
    return word;
  }));
  return () => element.replaceChildren(text);
}

function find(pair: Pair, onListing: boolean): HTMLElement | null {
  if (!onListing) return document.querySelector<HTMLElement>(pair.kind === 'book' ? '.book-cover' : '.chapter-title h1');
  const link = document.querySelector(`main a[href="${CSS.escape(pair.page)}"]`);
  return link?.querySelector<HTMLElement>(pair.kind === 'book' ? '.spine' : '.title-text') ?? null;
}

/** An element scrolled out of view would fly in from nowhere, so it only fades. */
function inView(element: HTMLElement) {
  const { top, height } = element.getBoundingClientRect();
  const middle = top + height / 2;
  return middle > 0 && middle < innerHeight;
}

/** Names this page's half of the pair, returning it if it can take part. */
function claim(pair: Pair | undefined, onListing: boolean, undo: Array<() => void>) {
  const element = pair && !reducedMotion.matches ? find(pair, onListing) : null;
  if (!pair || !element || !inView(element)) return;
  undo.push(pair.kind === 'book' ? name(element, 'book') : nameWords(element));
  return element;
}

function turnBook(opening: boolean, leaving: Box, arriving: Box) {
  const [spine, cover] = opening ? [leaving, arriving] : [arriving, leaving];
  const frames = bookTurn(spine, cover, arriving);
  const play = (transform: string[], half: 'old' | 'new') =>
    document.documentElement.animate({ transform }, {
      duration: opening ? OPEN_MS : SHELVE_MS,
      easing: EASE_IN_OUT,
      direction: opening ? 'normal' : 'reverse',
      fill: 'both',
      pseudoElement: `::view-transition-${half}(book)`,
    });
  const faces = [
    play(frames.spine, opening ? 'old' : 'new'),
    play(frames.cover, opening ? 'new' : 'old'),
  ];
  // These target the document, so they would outlive the transition and hold the
  // next book in this one's place.
  return () => faces.forEach((face) => face.cancel());
}

function beforePreparation(event: TransitionBeforePreparationEvent) {
  restore();
  const undo: Array<() => void> = [];
  const undoAll = () => undo.splice(0).forEach((step) => step());
  restore = undoAll;

  const load = event.loader;
  event.loader = async () => {
    await load();
    // A newer navigation may have replaced this one while its page loaded.
    if (event.defaultPrevented || event.signal.aborted) return;

    // The router photographs this page next, so name what is leaving now.
    const pair = pairFor(event.from.pathname, event.to.pathname);
    const main = document.querySelector<HTMLElement>('main');
    if (main) undo.push(name(main, 'page-leaving'));
    const leaving = claim(pair, !!pair?.opening, undo);

    const beforeSwap = (swap: TransitionBeforeSwapEvent) => {
      const from = leaving?.getBoundingClientRect();
      // Wait until the new page is in place and scrolled before measuring it.
      document.addEventListener('astro:after-swap', () => {
        const arriving = leaving && claim(pair, !pair?.opening, undo);
        const to = arriving?.getBoundingClientRect();
        if (pair && arriving) {
          document.documentElement.dataset.carrying = pair.kind;
          undo.push(() => delete document.documentElement.dataset.carrying);
        }
        if (pair?.kind === 'book' && from && to) {
          swap.viewTransition.ready.then(() => {
            // Already interrupted, so nothing would be left to cancel these.
            if (restore === undoAll) undo.push(turnBook(pair.opening, from, to));
          }, () => {});
        }
      }, { once: true });
      swap.viewTransition.finished.then(undoAll, undoAll);
    };
    document.addEventListener('astro:before-swap', beforeSwap, { once: true, signal: event.signal });
  };
}

if ('startViewTransition' in document) {
  document.addEventListener('astro:before-preparation', beforePreparation);
}
