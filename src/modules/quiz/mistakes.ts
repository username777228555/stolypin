/**
 * Scheduled retrieval: wrong answers return in 1, 3 and 7 days, then retire after three correct
 * repeats. Some right answers get a delayed knowledge check. Optional immediate practice only
 * reads the same queue; the caller must never record it as a scheduled answer.
 */
import type { Question } from '$lib/core/content/schema';
import { db, kvGet, kvSet } from '$lib/core/db';
import { asMistakeEntry, knownQuestion, mistakeFocusCounts, questionKey, selectMistakeRound,
  type MistakeEntry, type MistakeFocus } from './mistake-round';

const KEY = 'quiz-mistakes-v2';
const OLD_KEY = 'quiz-mistakes';
const LIMIT = 300;
const DAY = 86_400_000;
const STEPS = [1, 3, 7];
const CHECK_SHARE = 0.35;
const CHECK_DAYS = 7;

export { questionKey } from './mistake-round';

async function load(now: number): Promise<{ rows: unknown[]; writable: boolean }> {
  const current = await kvGet<unknown>(KEY, null);
  if (Array.isArray(current)) return { rows: current, writable: true };
  if (current !== null) return { rows: [], writable: false }; // Don't overwrite a damaged whole value.
  const legacy = await kvGet<unknown>(OLD_KEY, null);
  return {
    rows: Array.isArray(legacy) ? legacy.filter(knownQuestion).map((q) => ({ q, due: now, step: 0 })) : [],
    writable: true,
  };
}

function usable(rows: readonly unknown[]): MistakeEntry[] {
  return rows.map(asMistakeEntry).filter((entry): entry is MistakeEntry => !!entry);
}

let queue: Promise<void> = Promise.resolve();
/** Record one real answer, holding the existing kv row's transaction from read to commit. */
export function noteAnswer(question: Question, ok: boolean): Promise<'check' | 'mistake' | null> {
  // Questions can be Svelte proxies, which IndexedDB cannot clone.
  const q = JSON.parse(JSON.stringify(question)) as Question;
  type Previous = 'check' | 'mistake' | null;
  const run = queue.then(() => db.transaction('rw', db.kv, async (): Promise<Previous> => {
    const now = Date.now();
    const { rows, writable } = await load(now);
    if (!writable) throw new Error('mistake queue is not an array');
    const key = questionKey(q);
    const entries = rows.map(asMistakeEntry);
    const i = entries.findIndex((e) => e && questionKey(e.q) === key);
    const previous = i < 0 ? null : entries[i]!;
    const was = previous ? previous.check ? (previous.due <= now ? 'check' : null) : 'mistake' : null;

    if (!ok) {
      const row = { q, due: now + STEPS[0]! * DAY, step: 0 };
      if (i >= 0) rows[i] = row;
      else rows.push(row);
    } else if (previous) {
      if (previous.check && previous.due > now) return was;
      const step = previous.step + 1;
      if (previous.check || step >= STEPS.length) rows.splice(i, 1);
      else rows[i] = { ...previous, step, due: now + STEPS[step]! * DAY };
    } else if (Math.random() < CHECK_SHARE) {
      rows.push({ q, due: now + CHECK_DAYS * DAY, step: 0, check: true });
    } else return was;

    // Unplayable rows weren't offered; preserve their original payload with the usual storage cap.
    await kvSet(KEY, rows.slice(-LIMIT));
    return was;
  }));
  queue = run.then(() => undefined, () => undefined);
  return run;
}

export async function getMistakes(): Promise<Question[]> {
  return usable((await load(Date.now())).rows).filter((e) => !e.check).map((e) => e.q);
}

export async function mistakeRound(practice: boolean, focus: MistakeFocus | undefined, limit: number) {
  const now = Date.now();
  const valid = usable((await load(now)).rows);
  return {
    questions: selectMistakeRound(valid, { practice, focus, limit, now }),
    canPractice: valid.some((e) => !e.check),
  };
}

export async function mistakesStats() {
  const now = Date.now();
  const valid = usable((await load(now)).rows);
  const due = valid.filter((e) => e.due <= now);
  return {
    due: due.length, total: valid.filter((e) => !e.check).length, checks: due.filter((e) => e.check).length,
    focus: mistakeFocusCounts(valid),
  };
}
