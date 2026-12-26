import assert from 'node:assert/strict';
import test from 'node:test';
import { bookTurn, type Box } from '../src/transitions/book-turn.ts';
import { pairFor } from '../src/transitions/pairs.ts';

test('a book is shared between the shelf and its page, in both directions', () => {
  assert.deepEqual(pairFor('/books/', '/books/piranesi/'), { kind: 'book', page: '/books/piranesi/', opening: true });
  assert.deepEqual(pairFor('/books/piranesi', '/books'), { kind: 'book', page: '/books/piranesi/', opening: false });
});

test('a title is shared between the contents and its post, in both directions', () => {
  assert.deepEqual(pairFor('/', '/blog/hello/'), { kind: 'title', page: '/blog/hello/', opening: true });
  assert.deepEqual(pairFor('/blog/hello/', '/'), { kind: 'title', page: '/blog/hello/', opening: false });
});

test('other pages only fade', () => {
  for (const [from, to] of [['/', '/blog/'], ['/blog/', '/blog/hello/'], ['/', '/books/'], ['/books/a/', '/books/b/'], ['/about/', '/books/'], ['/books/', '/books/']]) {
    assert.equal(pairFor(from!, to!), undefined, `${from} to ${to}`);
  }
});

test('a book turn starts flat on the spine and ends flat on the cover', () => {
  const spine: Box = { left: 100, top: 300, width: 30, height: 200 };
  const cover: Box = { left: 60, top: 150, width: 240, height: 360 };
  for (const anchor of [spine, cover]) {
    const frames = bookTurn(spine, cover, anchor);
    assert.equal(frames.spine.length, frames.cover.length);
    const hinge = (x: number, y: number) =>
      `translate(${(x - anchor.left).toFixed(3)}px, ${(y - anchor.top).toFixed(3)}px)`;
    const [first, last] = [frames.spine[0]!, frames.cover.at(-1)!];
    // The spine hangs left of the hinge, which starts at its right edge.
    assert.ok(first.startsWith(hinge(130, 400)));
    assert.match(first, /rotateY\(0deg\) scale\(1\.00000\) translate\(-30\.000px, -100\.000px\)$/);
    assert.ok(last.startsWith(hinge(60, 330)));
    assert.match(last, /rotateY\(0deg\) scale\(1\.00000\) translate\(0px, -180\.000px\)$/);
    // The other face is edge-on, so it cannot be seen.
    assert.match(frames.cover[0]!, /rotateY\(90deg\)/);
    assert.match(frames.spine.at(-1)!, /rotateY\(-90deg\)/);
  }
});
