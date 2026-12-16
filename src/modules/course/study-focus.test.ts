/** The course overview and today's plan must prioritize the same action. */
import assert from 'node:assert/strict';
import test from 'node:test';
import type { LessonItem } from '$lib/core/content/schema';
import type { EpochRoadmap } from './olymp-plan';
import { pickStudyFocus } from './study-focus';

const makeLesson = (id: string, track: LessonItem['track'] = 'core'): LessonItem => ({
  id, title: id, order: 1, period: 'ancient', track,
  goals: [], sections: [], summary: [], entities: [], quiz: [],
});
const core = makeLesson('lesson-core');
const branch = makeLesson('lesson-culture', 'culture');
const exam: EpochRoadmap = {
  periodId: 'ancient', short: 'Древняя Русь', title: 'Древняя Русь', color: '#000',
  coreTotal: 3, coreDone: 3, dueCount: 0, examStatus: 'ready', stage: 'exam',
};

test('review leads, even if an exam is ready during sprint week', () => {
  assert.deepEqual(pickStudyFocus({
    reviews: [branch, core], epoch: exam, next: core, phase: 'sprint', state: {},
  }), { kind: 'review', lesson: branch, more: 1 });
});

test('a ready optional checkpoint is suggested before opening a new lesson', () => {
  assert.deepEqual(pickStudyFocus({
    reviews: [], epoch: exam, next: core, phase: 'steady', state: {},
  }), { kind: 'exam', epoch: exam });
});

test('sprint mode does not promote a new or started lesson', () => {
  assert.deepEqual(pickStudyFocus({
    reviews: [], epoch: { ...exam, examStatus: 'pending' }, next: branch, phase: 'sprint',
    state: { [branch.id]: { at: 2, step: 0 } },
  }), { kind: 'sprint' });
});

test('a started side-branch lesson can resume, and completion has no phantom step', () => {
  assert.deepEqual(pickStudyFocus({
    reviews: [], next: branch, phase: 'unset', state: { [branch.id]: { at: 2, step: 0 } },
  }), { kind: 'lesson', lesson: branch, opened: 2 });
  assert.equal(pickStudyFocus({ reviews: [], phase: 'completed', state: {} }), null);
});
