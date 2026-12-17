import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { CultureItem } from '$lib/core/content/schema';
import { MONUMENTS, MONUMENT_LETTERS, MONUMENT_ROUNDS, monumentPhotoCredit, type MonumentId } from './monuments-practice';

test('four monuments has four distinct ordered images per prompt and no author names in the visual alternatives', () => {
  const ids = Object.keys(MONUMENTS) as MonumentId[];
  assert.equal(ids.length, 4);
  assert.equal(new Set(MONUMENT_LETTERS).size, 4);
  assert.deepEqual(new Set(MONUMENT_ROUNDS.map((round) => round.target)), new Set(ids));
  const positions = MONUMENT_ROUNDS.map((round) => {
    assert.deepEqual(new Set(round.order), new Set(ids));
    assert.equal(round.order.length, 4);
    return round.order.findIndex((id) => id === round.target);
  });
  assert.equal(new Set(positions).size, 4);
  for (const id of ids) {
    const monument = MONUMENTS[id];
    assert.ok(monument.alt.length > 30 && monument.evidence.length > 40 && monument.limit.length > 25);
    for (const other of ids) assert.ok(!monument.alt.includes(MONUMENTS[other].architect));
    assert.equal(new URL(monument.source).protocol, 'https:');
  }
});

test('four photographs are local, licensed and credited separately from the architects', () => {
  const pack = resolve(process.cwd(), 'content/packs/osnova');
  const { culture } = JSON.parse(readFileSync(resolve(pack, 'data/05-c18.json'), 'utf8')) as { culture: CultureItem[] };
  for (const id of Object.keys(MONUMENTS) as MonumentId[]) {
    const item = culture.find((entry) => entry.id === id);
    assert.ok(item);
    assert.equal(item.period, 'c18');
    assert.equal(item.kind, 'architecture');
    assert.ok(item.imageQuiz !== false && item.image?.startsWith('images/culture/'));
    assert.ok(existsSync(resolve(pack, item.image!)));
    const credit = monumentPhotoCredit(item.imageInfo);
    assert.ok(credit);
    assert.ok(credit.source.startsWith('https://commons.wikimedia.org/wiki/File:'));
    assert.ok(credit.licenseUrl.startsWith('https://creativecommons.org/licenses/'));
    assert.notEqual(credit.author, MONUMENTS[id].architect);
    assert.equal(monumentPhotoCredit({ ...item.imageInfo, author: undefined }), undefined);
    assert.equal(monumentPhotoCredit({ ...item.imageInfo, source: 'https://other.invalid/example' }), undefined);
    assert.equal(monumentPhotoCredit({ ...item.imageInfo, license: '__proto__' }), undefined);
  }
});
