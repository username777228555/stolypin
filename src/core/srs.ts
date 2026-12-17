/** Spaced repetition on top of ts-fsrs (FSRS-6), persisted in IndexedDB. */
import { createEmptyCard, Rating, State, type Card, type Grade } from 'ts-fsrs';
import { db, emptyDay, type SrsRecord } from './db';
import { cardForecast } from './card-forecast';
import { formatInterval, todayKey } from './utils/format';
import { introducedCards, remainingNewCards, type ReviewRetention } from './srs-policy';
import { schedulerFor } from './srs-scheduler';

export { Rating, State };
export type { Grade };

function toCard(r: SrsRecord): Card {
  return {
    due: new Date(r.due),
    stability: r.stability,
    difficulty: r.difficulty,
    elapsed_days: r.elapsed_days,
    scheduled_days: r.scheduled_days,
    learning_steps: r.learning_steps,
    reps: r.reps,
    lapses: r.lapses,
    state: r.state as State,
    last_review: r.last_review ? new Date(r.last_review) : undefined,
  };
}

function fromCard(id: string, deck: string, addedAt: number, c: Card): SrsRecord {
  return {
    id, deck, addedAt,
    due: c.due.getTime(),
    stability: c.stability,
    difficulty: c.difficulty,
    elapsed_days: c.elapsed_days,
    scheduled_days: c.scheduled_days,
    learning_steps: c.learning_steps,
    reps: c.reps,
    lapses: c.lapses,
    state: c.state,
    last_review: c.last_review?.getTime(),
  };
}

/** Adds cards to the study pool as new (existing progress is kept). Returns how many were added. */
export async function enroll(deck: string, cardIds: string[]): Promise<number> {
  return db.transaction('rw', db.srs, async () => {
    const ids = [...new Set(cardIds)];
    const existing = new Set((await db.srs.bulkGet(ids)).filter(Boolean).map((r) => r!.id));
    const now = Date.now();
    const fresh = ids
      .filter((id) => !existing.has(id))
      .map((id, i) => fromCard(id, deck, now + i, createEmptyCard(new Date(now))));
    await db.srs.bulkPut(fresh);
    return fresh.length;
  });
}

export async function unenroll(deck: string): Promise<void> {
  await db.srs.where('deck').equals(deck).filter((r) => r.state === State.New).delete();
}

export async function newIntroducedToday(now = new Date()): Promise<number> {
  return introducedCards((await db.activity.get(todayKey(now)))?.newCards);
}

export interface Queue {
  due: SrsRecord[];
  fresh: SrsRecord[];
}

export async function buildQueue(opts: { deck?: string; newLimit: number; now?: number }): Promise<Queue> {
  const now = opts.now ?? Date.now();
  const all = opts.deck ? await db.srs.where('deck').equals(opts.deck).toArray() : await db.srs.toArray();
  const due = all.filter((r) => r.state !== State.New && r.due <= now).sort((a, b) => a.due - b.due);
  const remainingNew = remainingNewCards(opts.newLimit, await newIntroducedToday(new Date(now)));
  const fresh = all.filter((r) => r.state === State.New).sort((a, b) => a.addedAt - b.addedAt).slice(0, remainingNew);
  return { due, fresh };
}

export function previewIntervals(r: SrsRecord, now = new Date(), retention?: ReviewRetention): Record<Grade, string> {
  const log = schedulerFor(retention).repeat(toCard(r), now);
  const out = {} as Record<Grade, string>;
  for (const g of [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy] as Grade[]) {
    const days = (log[g].card.due.getTime() - now.getTime()) / 86400000;
    out[g] = formatInterval(days);
  }
  return out;
}

export interface GradeOptions {
  newLimit: number;
  retention?: ReviewRetention;
  now?: Date;
}

export type GradeResult =
  | { kind: 'graded'; next: SrsRecord; wasNew: boolean }
  | { kind: 'new-limit' }
  | { kind: 'stale' };

/** A queue is only a preview. The live card and today's quota are checked at the write boundary. */
export async function grade(r: SrsRecord, rating: Grade, opts: GradeOptions): Promise<GradeResult> {
  const now = opts.now ?? new Date();
  const day = todayKey(now);
  return db.transaction('rw', [db.srs, db.reviews, db.activity], async (): Promise<GradeResult> => {
    const live = await db.srs.get(r.id);
    // A concurrent session, removal, or restored card must not consume this answer or its XP.
    if (!live || (Object.keys(live) as (keyof SrsRecord)[]).some((k) => live[k] !== r[k]) ||
        (Object.keys(r) as (keyof SrsRecord)[]).some((k) => live[k] !== r[k])) return { kind: 'stale' };

    const wasNew = live.state === State.New;
    const activity = wasNew ? (await db.activity.get(day)) ?? emptyDay(day) : null;
    if (activity && !remainingNewCards(opts.newLimit, activity.newCards)) return { kind: 'new-limit' };

    const { card } = schedulerFor(opts.retention).next(toCard(live), now, rating);
    const next = fromCard(live.id, live.deck, live.addedAt, card);
    await db.srs.put(next);
    await db.reviews.add({ cardId: live.id, ts: now.getTime(), rating, prevState: live.state });
    if (activity) await db.activity.put({ ...activity, newCards: introducedCards(activity.newCards) + 1 });
    return { kind: 'graded', next, wasNew };
  });
}

export interface DeckProgress {
  enrolled: number;
  fresh: number;
  learning: number;
  review: number;
  due: number;
  mature: number;
}

export async function deckProgress(deck?: string): Promise<DeckProgress> {
  const rows = deck ? await db.srs.where('deck').equals(deck).toArray() : await db.srs.toArray();
  const now = Date.now();
  return {
    enrolled: rows.length,
    fresh: rows.filter((r) => r.state === State.New).length,
    learning: rows.filter((r) => r.state === State.Learning || r.state === State.Relearning).length,
    review: rows.filter((r) => r.state === State.Review).length,
    due: rows.filter((r) => r.state !== State.New && r.due <= now).length,
    mature: rows.filter((r) => r.state === State.Review && r.scheduled_days >= 21).length,
  };
}

/** Due counts for the next `days` days (forecast chart). */
export async function forecast(days = 7): Promise<number[]> {
  const rows = await db.srs.where('state').notEqual(State.New).toArray();
  return cardForecast(rows, new Date().setHours(0, 0, 0, 0), days, 'daily');
}
