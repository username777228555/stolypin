import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { VISUAL_SOURCE_COLLECTION, matchesReviewedVisualAsset } from './visual-source-manifest';

const sha = (url: URL) => createHash('sha256').update(readFileSync(url)).digest('hex');
const pack = new URL('../../../content/packs/osnova/', import.meta.url);

const witnesses = [
  ['e-likvidatsiya-negramotnosti', '08-interwar.json', 'cea5c9d402350a27d69d1f382a5436714f7308ffefeceb31d2b1365638e86b16'],
  ['e-severnyy-polyus-1', '08-interwar.json', '5e018c1f5c3a2fcfb148aa0eebe0db620e925365a63d846231701299478acb7a'],
  ['e-denezhnaya-reforma-petra-i', '05-c18.json', '9a01a359908c9a85ab209d3f7dd226b6c0cdf00d9cc11636dd1467b21a58e5ac'],
] as const;

test('the reference collection has four distinct visual-source genres and two kinds of dates', () => {
  const cases = VISUAL_SOURCE_COLLECTION;
  assert.equal(cases.length, 4);
  assert.equal(new Set(cases.map(({ id }) => id)).size, 4);
  assert.deepEqual(cases.map(({ genre }) => genre), ['Карикатура', 'Агитационный плакат', 'Почтовая марка', 'Памятная монета']);
  assert.ok(cases.every((entry) => entry.alt && entry.prompt && entry.context && entry.limit && entry.credit && entry.rights));
  assert.ok(cases.every(({ sourceHref, imageHref }) => [sourceHref, imageHref].every((href) => new URL(href).protocol === 'https:')));
  assert.match(cases.find(({ id }) => id === 'north-pole-postage-1938')?.date ?? '', /1938.*1937/);
  assert.match(cases.find(({ id }) => id === 'petrine-reform-coin-2004')?.date ?? '', /2004.*1704/);
});

test('each reused pack image and the exact local cartoon reproduce the checked originals', () => {
  const ids = VISUAL_SOURCE_COLLECTION.flatMap(({ media }) => media.kind === 'event' ? [media.id] : []);
  assert.deepEqual(ids, witnesses.map(([id]) => id));
  for (const [id, file, expected] of witnesses) {
    const data = JSON.parse(readFileSync(new URL(`data/${file}`, pack), 'utf8')) as { events: { id: string; image?: string }[] };
    const image = data.events.find((event) => event.id === id)?.image;
    assert.ok(image, id);
    const media = VISUAL_SOURCE_COLLECTION.find(({ media }) => media.kind === 'event' && media.id === id)?.media;
    assert.ok(media?.kind === 'event');
    assert.ok(matchesReviewedVisualAsset(media, { source: 'builtin', dir: 'osnova' }, image));
    assert.equal(sha(new URL(image, pack)), expected, id);
  }
  assert.equal(sha(new URL('./visual-sources-media/bilibin-donkey-1906.jpeg', import.meta.url)),
    '340caeb10cd2862812a45b6c28b8b91c1383c8d31e7bab279e4a8b65a3ed884b');
});

test('a different file or non-core pack is not presented with the curated source credit', () => {
  const media = VISUAL_SOURCE_COLLECTION.find((entry) => entry.id === 'north-pole-postage-1938')?.media;
  assert.ok(media?.kind === 'event');
  assert.equal(matchesReviewedVisualAsset(media, { source: 'builtin', dir: 'osnova' }, 'images/another.jpg'), false);
  assert.equal(matchesReviewedVisualAsset(media, { source: 'user', dir: 'osnova' }, media.path), false);
  assert.equal(matchesReviewedVisualAsset(media, { source: 'builtin', dir: 'different' }, media.path), false);
});
