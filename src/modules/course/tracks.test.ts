import test from 'node:test';
import assert from 'node:assert/strict';
import type { LessonItem } from '$lib/core/content/schema';
import {
  adjacentInTrack,
  CULTURE_TRACK_IDS,
  epochBranches,
  lessonsInTrack,
  lessonTrack,
  SPECIAL_TRACK_IDS,
  TRACK_LIST,
  trackCounts,
} from './tracks';

const mk = (id: string, period: string, order: number, track?: LessonItem['track']): LessonItem => ({
  id,
  period,
  order,
  track,
  title: id,
  goals: ['Цель'],
  sections: [{ title: 'Р1', text: 'Текст' }],
  summary: ['Итог'],
  entities: ['e-1', 'e-2', 'e-3'],
  quiz: [],
});

test('CULTURE_TRACK_IDS and SPECIAL_TRACK_IDS do not overlap', () => {
  for (const id of CULTURE_TRACK_IDS) {
    assert.equal(SPECIAL_TRACK_IDS.has(id), false, `${id} should not be in both culture and special`);
  }
});

test('TRACK_LIST uses plain Russian labels without ВИД abbreviation', () => {
  for (const t of TRACK_LIST) {
    assert.equal(/\bВИД\b/.test(t.label), false, `Track label should not contain ВИД: ${t.label}`);
    assert.equal(/\bВИД\b/.test(t.title), false, `Track title should not contain ВИД: ${t.title}`);
    assert.equal(/\bВИД\b/.test(t.description), false, `Track description should not contain ВИД: ${t.description}`);
  }
});

test('lessonTrack respects explicit track override and curated branch sets', () => {
  assert.equal(lessonTrack(mk('l-c19-reformy', 'c19', 10)), 'core');
  assert.equal(lessonTrack(mk('l-c19-kultura', 'c19', 26)), 'core'); // 1 overview culture lesson stays in core
  assert.equal(lessonTrack(mk('l-c19-peredvizhniki', 'c19', 29)), 'culture');
  assert.equal(lessonTrack(mk('l-c18-ordena', 'c18', 15)), 'special');
  assert.equal(lessonTrack(mk('l-c19-peredvizhniki', 'c19', 29, 'core')), 'core');
});

test('lessonsInTrack, trackCounts, and adjacentInTrack isolate navigation within a branch', () => {
  const lessons = [
    mk('l-c19-otmena', 'c19', 9),
    mk('l-c19-zhivopis-1', 'c19', 28),
    mk('l-c19-reformy', 'c19', 10),
    mk('l-c19-peredvizhniki', 'c19', 29),
    mk('l-c19-dogovory', 'c19', 14),
  ];
  assert.deepEqual(trackCounts(lessons), { core: 2, culture: 2, special: 1 });
  assert.deepEqual(lessonsInTrack(lessons, 'core').map((l) => l.id), ['l-c19-otmena', 'l-c19-reformy']);

  const adjCore = adjacentInTrack(lessons, 'l-c19-otmena');
  assert.equal(adjCore.track, 'core');
  assert.equal(adjCore.prev, undefined);
  assert.equal(adjCore.next?.id, 'l-c19-reformy');

  const adjCulture = adjacentInTrack(lessons, 'l-c19-zhivopis-1');
  assert.equal(adjCulture.track, 'culture');
  assert.equal(adjCulture.next?.id, 'l-c19-peredvizhniki');
});

test('epochBranches groups core, special, and culture lessons within a single epoch sorted by order', () => {
  const lessons = [
    mk('l-c19-reformy', 'c19', 10),
    mk('l-c19-otmena', 'c19', 9),
    mk('l-c19-peredvizhniki', 'c19', 29),
    mk('l-c19-zhivopis-1', 'c19', 28),
    mk('l-c19-dogovory', 'c19', 14),
    mk('l-c18-ordena', 'c18', 15),
  ];
  const branches = epochBranches(lessons, 'c19');
  assert.deepEqual(branches.core.map((l) => l.id), ['l-c19-otmena', 'l-c19-reformy']);
  assert.deepEqual(branches.special.map((l) => l.id), ['l-c19-dogovory']);
  assert.deepEqual(branches.culture.map((l) => l.id), ['l-c19-zhivopis-1', 'l-c19-peredvizhniki']);
});
