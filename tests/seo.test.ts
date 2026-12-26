import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shareSize, twitterCard } from '../src/seo/share-image.ts';
import { blogPosting, serialiseJsonLd, siteAuthor } from '../src/seo/structured-data.ts';

test('portrait covers use the small card, wide images the large one', () => {
  assert.equal(twitterCard({ width: 800, height: 1050 }), 'summary');
  assert.equal(twitterCard({ width: 1200, height: 630 }), 'summary_large_image');
});

test('share images never declare more than the original holds', () => {
  assert.deepEqual(shareSize({ width: 2400, height: 1600 }), { width: 1200, height: 630 });
  assert.deepEqual(shareSize({ width: 600, height: 600 }), { width: 600, height: 315 });
});

test('describes a post, with dates only when it has them', () => {
  const site = new URL('https://alexanderlee.tech');
  const post = {
    title: 'A post', description: 'About it.', url: new URL('/blog/a-post/', site), image: new URL('/a.jpg', site),
    author: siteAuthor('Alexander Lee', site),
  };
  const draft = blogPosting(post);
  assert.ok(!('datePublished' in draft) && !('dateModified' in draft));
  const published = blogPosting({ ...post, publishedDate: new Date('2026-12-02') });
  assert.equal(published.datePublished, '2026-12-02');
  assert.deepEqual(published.author, {
    '@type': 'Person', '@id': 'https://alexanderlee.tech/about/#person',
    name: 'Alexander Lee', url: 'https://alexanderlee.tech/about/',
  });
});

test('structured data cannot close its script element', () => {
  const json = serialiseJsonLd({ name: '</script><b>' });
  assert.ok(!json.includes('<'));
  assert.equal(JSON.parse(json).name, '</script><b>');
});
