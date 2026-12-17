export const DEFAULT_NEW_PER_DAY = 20;

const asCount = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : fallback;

export const introducedCards = (value: unknown): number => asCount(value, 0);

/** Old settings and legacy daily rows can lack these counters. Preserve valid user limits. */
export function remainingNewCards(limit: unknown, introduced: unknown): number {
  return Math.max(0, asCount(limit, DEFAULT_NEW_PER_DAY) - introducedCards(introduced));
}

export type ReviewRetention = 0.85 | 0.90;
export const DEFAULT_REVIEW_RETENTION: ReviewRetention = 0.90;

export function reviewRetention(value: unknown): ReviewRetention {
  return value === 0.85 ? 0.85 : DEFAULT_REVIEW_RETENTION;
}
