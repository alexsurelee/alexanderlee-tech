import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

interface Rule { from: string; to: string; status: number }

const rules: Rule[] = readFileSync(new URL('../public/_redirects', import.meta.url), 'utf8')
  .split('\n')
  .filter((line) => line.trim() && !line.startsWith('#'))
  .map((line) => {
    const [from, to, status] = line.trim().split(/\s+/);
    return { from, to, status: Number(status) };
  });

/** First matching rule wins, with one trailing splat, as Cloudflare applies them. */
function resolve(path: string): string | undefined {
  for (const { from, to } of rules) {
    if (from === path) return to;
    if (from.endsWith('*') && path.startsWith(from.slice(0, -1))) {
      return to.replace(':splat', path.slice(from.length - 1));
    }
  }
  return undefined;
}

test('old review addresses move permanently to the books section', () => {
  assert.equal(resolve('/reviews'), '/books/');
  assert.equal(resolve('/reviews/'), '/books/');
  assert.equal(resolve('/reviews/piranesi/'), '/books/piranesi/');
  assert.ok(rules.every((rule) => rule.status === 301));
  assert.equal(resolve('/books/piranesi/'), undefined, 'no redirect loop');
});
