/**
 * Что известно об учёбе на ближайшие дни — общее для напоминаний (core/reminders.ts) и виджетов
 * (modules/widgets/native.ts): занимались ли сегодня, серия, сколько карточек вернётся на повторение к концу
 * каждого дня, какой урок пора повторить, какой новый — следующий, и какие события вы уже учили в карточках.
 *   const o = await outlook(15);   // o.cardsByDay[2] — карточки к концу послезавтра
 */
import { db } from './db';
import { State } from './srs';
import { cardForecast } from './card-forecast';
import { settings } from './settings.svelte';
import { progress } from './progress.svelte';
import { kb } from './content/kb.svelte';
import { todayKey } from './utils/format';
import { duePlan } from '$lib/modules/course/progress';
import type { PlanLesson } from './reminder-plan';

const DAY = 86_400_000;

export interface Outlook {
  now: Date;
  studiedToday: boolean;
  /** Days since the last day with any study (0 — today); undefined — never studied. */
  sinceStudy?: number;
  streak: number;
  xp: number;
  goal: number;
  name?: string;
  /** Cards due by the end of each day, index = days from today (they pile up until reviewed). */
  cardsByDay: number[];
  /** The earliest lesson review due by the end of each day. */
  lessonByDay: (PlanLesson | undefined)[];
  /** The next lesson of the course not read yet. */
  next?: PlanLesson;
  /** Events the learner has already reviewed in cards (for the question of the day). */
  met: Set<string>;
}

const planLesson = ({ id, title, minutes }: PlanLesson): PlanLesson => ({ id, title, minutes });

export async function outlook(days: number, now = new Date()): Promise<Outlook> {
  const start = new Date(now).setHours(0, 0, 0, 0);
  const seen = await db.srs.where('state').notEqual(State.New).toArray();
  const { state, next } = await duePlan();
  // Until a review is completed, the same earliest lesson stays due on every subsequent day.
  let earliest: { due: number; lesson: PlanLesson } | undefined;
  for (const lesson of kb.lessons) {
    const due = state[lesson.id]?.due;
    if (due && (!earliest || due < earliest.due)) earliest = { due, lesson };
  }
  const lastDay = [...progress.days].reverse().find((d) => d.xp > 0)?.date;
  const studiedToday = progress.today.date === todayKey(now) && progress.today.xp > 0;
  return {
    now,
    studiedToday,
    sinceStudy: studiedToday ? 0 : lastDay ? Math.round((start - new Date(`${lastDay}T00:00:00`).getTime()) / DAY) : undefined,
    streak: progress.streak,
    xp: studiedToday ? progress.today.xp : 0,
    goal: Math.max(1, settings.dailyGoal),
    name: settings.name.trim() || undefined,
    cardsByDay: cardForecast(seen, start, days, 'cumulative'),
    lessonByDay: Array.from({ length: days }, (_, day) =>
      earliest && earliest.due < start + (day + 1) * DAY ? planLesson(earliest.lesson) : undefined,
    ),
    next: next && planLesson(next),
    met: new Set(seen.filter((r) => r.id.startsWith('a:e:')).map((r) => r.id.slice(4))),
  };
}
