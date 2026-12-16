import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, type TestContext } from 'node:test';

// These cases all stop before the script touches the network.
const script = fileURLToPath(new URL('../scripts/new-review.ts', import.meta.url));

async function fixture(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), 'new-review-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return {
    directory: join(root, 'src/content/reviews'),
    run: (...args: string[]) => spawnSync(process.execPath, [
      '--import', import.meta.resolve('tsx'), script, ...args,
    ], { cwd: root, encoding: 'utf8' }),
  };
}

test('rejects invalid ISBNs without creating anything', async (t) => {
  const { directory, run } = await fixture(t);
  for (const isbn of ['123', '9781526622427', 'not-an-isbn']) {
    const result = run('--no-upload', isbn);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Not a valid ISBN/);
  }
  await assert.rejects(readdir(directory), { code: 'ENOENT' });
});

test('requires an ISBN when no interactive terminal is available', async (t) => {
  const { run } = await fixture(t);
  const result = run('--no-upload');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /isbn/i);
});

test('refuses a second review of the same book, matching ISBN-10 input, and prints its path', async (t) => {
  const { directory, run } = await fixture(t);
  await mkdir(directory, { recursive: true });
  const path = join(directory, 'layered-design.md');
  const original = '---\nbook:\n  isbn: "9781801813785"\n  title: Layered Design\n---\n\nMy review.\n';
  await writeFile(path, original);
  const result = run('--no-upload', '1-80181-378-7');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /already exists: src\/content\/reviews\/layered-design\.md/);
  assert.equal(await readFile(path, 'utf8'), original);
});

test('refuses to refresh a review that does not exist', async (t) => {
  const { run } = await fixture(t);
  const result = run('--refresh', '--no-upload', '9781801813785');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /No review of 9781801813785 to refresh/);
});
