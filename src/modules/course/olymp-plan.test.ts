import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { LessonItem, Period } from '$lib/core/content/schema';
import { buildEpochRoadmaps, computeOlympiadPlan, daysUntilDate, formatGoalDate } from './olymp-plan';

const PERIODS: Period[] = [
  { id: 'ancient', title: 'Древняя Русь', short: 'Древняя Русь', range: 'IX–XII вв.', from: 862, to: 1132, color: '#7c1d2b', description: '' },
  { id: 'c19', title: 'XIX век', short: 'XIX век', range: '1801–1900', from: 1801, to: 1900, color: '#2b4f8c', description: '' },
];

const mkLesson = (id: string, period: string, order: number, track?: 'core' | 'culture' | 'special'): LessonItem => ({
  id,
  title: `Урок ${id}`,
  period,
  order,
  track,
  goals: ['Цель'],
  sections: [{ title: 'Раздел', text: 'Текст' }],
  summary: ['Главное'],
  entities: [],
  quiz: [],
});

const LESSONS: LessonItem[] = [
  mkLesson('l-1', 'ancient', 1, 'core'),
  mkLesson('l-2', 'ancient', 2, 'core'),
  mkLesson('l-c', 'ancient', 3, 'culture'),
  mkLesson('l-3', 'c19', 1, 'core'),
  mkLesson('l-4', 'c19', 2, 'core'),
  mkLesson('l-5', 'c19', 3, 'core'),
];

describe('olymp-plan', () => {
  it('computes calendar day differences cleanly without timezone drift', () => {
    const now = new Date(2026, 11, 6, 22, 30); // 6 Dec 2026 22:30 local
    assert.equal(daysUntilDate('2026-12-06', now), 0);
    assert.equal(daysUntilDate('2026-12-13', now), 7);
    assert.equal(daysUntilDate('2026-12-05', now), -1);
    assert.equal(daysUntilDate('2026-02-31', now), null);
    assert.equal(formatGoalDate('2027-01-20'), '20 января 2027');
  });

  it('returns unset state with active epoch roadmap when no goal is configured', () => {
    const plan = computeOlympiadPlan({
      goal: null,
      periods: PERIODS,
      lessons: LESSONS,
      state: { 'l-1': { done: 1, step: 0 } },
      exams: {},
      now: new Date(2026, 11, 6),
    });
    assert.equal(plan.phase, 'unset');
    assert.equal(plan.coreTotal, 5);
    assert.equal(plan.coreDone, 1);
    assert.equal(plan.activeEpoch?.periodId, 'ancient');
    assert.equal(plan.activeEpoch?.nextLesson?.id, 'l-2');
  });

  it('calculates steady weekly pace from remaining core lessons and target date', () => {
    // 4 lessons left, 28 days left -> 21 study days (3 weeks) -> ceil(4 / 3) = 2 lessons/week
    const plan = computeOlympiadPlan({
      goal: { kind: 'vsosh', date: '2027-01-03' },
      periods: PERIODS,
      lessons: LESSONS,
      state: { 'l-1': { done: 1, step: 0 } },
      exams: {},
      now: new Date(2026, 11, 6),
    });
    assert.equal(plan.phase, 'steady');
    assert.equal(plan.daysLeft, 28);
    assert.equal(plan.pace?.lessonsPerWeek, 2);
    assert.equal(plan.pace?.projectsPerWeek, 2);
    assert.equal(plan.pace?.mapsPerWeek, 3);
    assert.match(plan.rhythmLine, /2 урока/);
  });

  it('switches into gentle sprint revision mode within 7 days before the olympiad', () => {
    const plan = computeOlympiadPlan({
      goal: { kind: 'list', date: '2026-12-11' },
      periods: PERIODS,
      lessons: LESSONS,
      state: {},
      exams: {},
      now: new Date(2026, 11, 6),
    });
    assert.equal(plan.phase, 'sprint');
    assert.equal(plan.daysLeft, 5);
    assert.equal(plan.pace?.lessonsPerWeek, 0);
    assert.match(plan.rhythmLine, /5 дней/);
  });

  it('advances epoch roadmap stage to exam when all core lessons in the epoch are done', () => {
    const roadmaps = buildEpochRoadmaps(
      PERIODS,
      LESSONS,
      { 'l-1': { done: 1, step: 0 }, 'l-2': { done: 1, step: 0 } },
      {},
    );
    assert.equal(roadmaps[0]?.stage, 'exam');
    assert.equal(roadmaps[0]?.examStatus, 'ready');
    assert.equal(roadmaps[1]?.stage, 'lessons');
  });
});
