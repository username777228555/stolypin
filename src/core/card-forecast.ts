/**
 * Pass reviewed cards only (the database query excludes new cards). Practice shows daily counts; reminders and widgets
 * need cumulative totals if the learner does not study again. Both include overdue cards today.
 */
export function cardForecast(
  rows: readonly { due: number }[],
  midnight: number,
  days: number,
  mode: 'daily' | 'cumulative',
): number[] {
  const counts = Array.from({ length: days }, () => 0);
  for (const { due } of rows) {
    const day = Math.max(0, Math.floor((due - midnight) / 86_400_000));
    if (day < counts.length) counts[day]!++;
  }
  if (mode === 'cumulative') {
    for (let i = 1; i < counts.length; i++) counts[i]! += counts[i - 1]!;
  }
  return counts;
}
