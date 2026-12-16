/**
 * Course progress: which lessons are done and when each comes back for review. A lesson is learnt, not
 * just read: its final check («Проверка») marks it done, then the same questions return after 2, 7 and
 * 21 days («Повторение урока»); a review below 60% does not advance and comes back in 2 days.
 *
 *   lessonFinished(id, share)   // after the lesson's quiz (first pass or review), share of right answers 0..1
 *   courseState()               // { [lessonId]: LessonState }
 *   duePlan()                   // { due: lessons to review today, next: the first lesson not done yet }
 *   lessonSession(id)           // the open pass of a lesson (answers, step reached), until its quiz is finished
 */
import { db, kvGet, kvSet } from '$lib/core/db';
import { kb } from '$lib/core/content/kb.svelte';
import type { LessonItem } from '$lib/core/content/schema';
import type { RecallAttempt } from './recall';

const KEY = 'course-v1';
const SESSION = 'lesson-session-v1';
const DAY = 86_400_000;
/** Days until the next review after the first pass, the 1st and the 2nd review. */
const STEPS = [2, 7, 21];
const PASS = 0.6;

export interface LessonState {
  /** First completion of the lesson's check. */
  done?: number;
  /** Reviews passed so far (0 — only the first pass). */
  step: number;
  /** When the next review is due; absent after the last step. */
  due?: number;
  /** Share of right answers on the last attempt. */
  last?: number;
  /** Section the student stopped at (resume reading). */
  at?: number;
  /** The «Даты урока» drill was completed. */
  dates?: number;
  /** Last «Вспомните урок»: share of the points recalled and when. */
  recall?: { share: number; ts: number };
}

export const courseState = () => kvGet<Record<string, LessonState>>(KEY, {});

// Both maps are stored as single IndexedDB rows; hold the write transaction from read to commit.
const writeProgress = <T>(update: () => Promise<T>): Promise<T> => db.transaction('rw', db.kv, update);

export function lessonFinished(id: string, share: number): Promise<LessonState> {
  return writeProgress(async () => {
    const all = await courseState();
    const prev = all[id];
    const now = Date.now();
    let next: LessonState;
    if (!prev?.done) next = { ...prev, done: now, step: 0, due: now + STEPS[0]! * DAY, last: share };
    else if (share < PASS) next = { ...prev, due: now + STEPS[0]! * DAY, last: share };
    else {
      const step = prev.step + 1;
      next = { ...prev, step, due: step < STEPS.length ? now + STEPS[step]! * DAY : undefined, last: share };
    }
    delete next.at;
    all[id] = next;
    await kvSet(KEY, all);
    // Either complete the lesson and remove its draft together, or keep both unchanged.
    await removeLessonSession(id);
    return next;
  });
}

/**
 * One pass through a lesson as the page last showed it: answers to the warm-up and section questions, the
 * sections opened, the step (reading, recall, final). Leaving the lesson — for «Даты урока», an entity card or
 * another tab — must not wipe it; the pass ends when the lesson's quiz is finished (lessonFinished).
 */
export interface LessonSession {
  shown: number;
  /** Zero-based section at the top of the reader, separate from the number opened. */
  readingSection?: number;
  phase: 'read' | 'recall' | 'final';
  review?: boolean;
  /** Scores by question key: `w0` warm-up, `s2-0` check 0 of section 2. */
  scores: Record<string, number>;
  recalled?: RecallAttempt;
  ts: number;
}

const lessonSessions = () => kvGet<Record<string, LessonSession>>(SESSION, {});
export const lessonSession = async (id: string) => (await lessonSessions())[id];

export function saveLessonSession(id: string, s: LessonSession): Promise<void> {
  return writeProgress(async () => {
    const all = await lessonSessions();
    all[id] = s;
    // Keep the recent passes only: an abandoned lesson should not live here forever.
    const keep = Object.entries(all).sort((a, b) => b[1].ts - a[1].ts).slice(0, 30);
    await kvSet(SESSION, Object.fromEntries(keep));
  });
}

/** Only call this from an open progress transaction. */
async function removeLessonSession(id: string): Promise<void> {
  const all = await lessonSessions();
  if (!(id in all)) return;
  delete all[id];
  await kvSet(SESSION, all);
}

export const clearLessonSession = (id: string): Promise<void> =>
  writeProgress(() => removeLessonSession(id));

function updateLesson(id: string, change: (prev: LessonState | undefined) => LessonState | undefined): Promise<void> {
  return writeProgress(async () => {
    const all = await courseState();
    const next = change(all[id]);
    if (!next) return;
    all[id] = next;
    await kvSet(KEY, all);
  });
}

export function lessonDatesDone(id: string): Promise<void> {
  return updateLesson(id, (prev) => ({ ...(prev ?? { step: 0 }), dates: Date.now() }));
}

export function lessonRecalled(id: string, share: number): Promise<void> {
  return updateLesson(id, (prev) => ({ ...(prev ?? { step: 0 }), recall: { share, ts: Date.now() } }));
}

/** Remembers the section being read, so the lesson opens where it was left. */
export function lessonAt(id: string, at: number): Promise<void> {
  return updateLesson(id, (prev) => prev?.done ? undefined : { ...(prev ?? { step: 0 }), at });
}

export async function duePlan(): Promise<{ due: LessonItem[]; next: LessonItem | undefined; state: Record<string, LessonState> }> {
  const state = await courseState();
  const now = Date.now();
  const due = kb.lessons.filter((l) => (state[l.id]?.due ?? Infinity) <= now);
  // A started lesson first, then the first one not done in course order.
  const next = kb.lessons.find((l) => state[l.id]?.at !== undefined && !state[l.id]?.done) ?? kb.lessons.find((l) => !state[l.id]?.done);
  return { due, next, state };
}

export const daysUntil = (ts: number) => Math.max(0, Math.ceil((ts - Date.now()) / DAY));
