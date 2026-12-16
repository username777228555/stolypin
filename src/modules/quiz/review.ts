/** Read-only review of the current attempt. Never feeds responses back to the spaced-repetition queue. */
import type { Question } from '$lib/core/content/schema';
import { formatYear } from '$lib/core/utils/format';

export type ReviewState = 'correct' | 'guessed' | 'partial' | 'wrong' | 'skipped';

export function reviewState(score: number | undefined, guessed = false): ReviewState {
  if (score === undefined) return 'skipped';
  if (guessed) return 'guessed';
  if (score >= 0.999) return 'correct';
  return score > 0 ? 'partial' : 'wrong';
}

/** Questions without an explanation still have a key. Never render an incorrect fragment as a solution. */
export function answerKey(q: Question): string {
  switch (q.type) {
    case 'single': return q.options[q.answer];
    case 'multiple': return q.answers.map((i) => q.options[i]).join('\n');
    case 'year': return formatYear(q.answer, !!q.tolerance);
    case 'text':
    case 'hints': return q.answers[0];
    case 'order': return q.items.map((item, i) => `${i + 1}. ${item}`).join('\n');
    case 'match': return q.pairs.map(([a, b]) => `${a} — ${b}`).join('\n');
    case 'errors': return q.segments.filter((s) => s.wrong)
      .map((s) => `«${s.text.trim()}»${s.fix ? ` → ${s.fix}` : ''}`).join('\n');
    case 'open': return q.answer;
  }
}
