/** Pick the same first action for «Главная» and «Курс», with optional scope supplied by the caller. */
import type { LessonItem } from '$lib/core/content/schema';
import type { EpochRoadmap, PlanPhase } from './olymp-plan';
import type { LessonState } from './progress';

export type StudyFocus =
  | { kind: 'review'; lesson: LessonItem; more: number }
  | { kind: 'exam'; epoch: EpochRoadmap }
  | { kind: 'lesson'; lesson: LessonItem; opened: number | undefined }
  | { kind: 'sprint' };

export function pickStudyFocus(input: {
  reviews: readonly LessonItem[];
  epoch?: EpochRoadmap | null;
  next?: LessonItem;
  phase: PlanPhase;
  state: Readonly<Record<string, LessonState>>;
}): StudyFocus | null {
  const { reviews, epoch, next, phase, state } = input;
  const review = reviews[0];
  if (review) return { kind: 'review', lesson: review, more: reviews.length - 1 };
  if (epoch?.examStatus === 'ready') return { kind: 'exam', epoch };
  if (phase === 'sprint') return { kind: 'sprint' };
  return next ? { kind: 'lesson', lesson: next, opened: state[next.id]?.at } : null;
}
