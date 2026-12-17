import { QuestionSchema, type Question } from '$lib/core/content/schema';

export const MISTAKE_FOCUS = [
  { id: 'dates', label: 'Даты' },
  { id: 'order', label: 'Порядок' },
  { id: 'causes', label: 'Причины и следствия' },
] as const;
export type MistakeFocus = (typeof MISTAKE_FOCUS)[number]['id'];

export interface MistakeEntry {
  q: Question;
  due: number;
  step: number;
  /** A delayed check of a right answer, not a mistake. */
  check?: boolean;
}

export const questionKey = (q: Question) =>
  JSON.stringify([q.type, q.prompt, q.excerpt ?? '', 'options' in q ? q.options : 'items' in q ? q.items : 'pairs' in q ? q.pairs : 'hints' in q ? q.hints : 'segments' in q ? q.segments.map((s) => s.text) : 'answer' in q ? q.answer : '']);

export function knownQuestion(value: unknown): value is Question {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  // Generated questions can carry metadata the curated QuestionSchema intentionally doesn't store.
  // Validate the playable part but never strip metadata from the stored original.
  const { period, entity, skill, ...question } = value as Record<string, unknown>;
  if (![period, entity, skill].every((x) => x === undefined || typeof x === 'string')) return false;
  return QuestionSchema.safeParse(question).success;
}

export function asMistakeEntry(value: unknown): MistakeEntry | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const row = value as Partial<MistakeEntry>;
  return Number.isFinite(row.due) && Number.isInteger(row.step) && row.step! >= 0 &&
    (row.check === undefined || typeof row.check === 'boolean') && knownQuestion(row.q)
    ? row as MistakeEntry : null;
}

export function parseMistakeFocus(value: string | null): MistakeFocus | undefined {
  return MISTAKE_FOCUS.find(({ id }) => id === value)?.id;
}

export function mistakeFocus(q: Question & { skill?: string }): MistakeFocus | undefined {
  if (q.type === 'order') return 'order'; // An explicit ordered answer, not an inferred chronology.
  if (q.type === 'year' || q.skill === 'dates') return 'dates';
  // The graph-generated cause/outcome questions carry these concrete named answer criteria.
  // A generic «Анализ» tag, an excerpt, or an arbitrary open answer is not causal evidence.
  if (q.type === 'open' && q.criteria.some((c) => /^(?:Названа причина|Названо последствие):\s+\S/iu.test(c))) return 'causes';
  return undefined;
}

export function selectMistakeRound(
  entries: readonly MistakeEntry[],
  { practice, focus, now, limit }: { practice: boolean; focus?: MistakeFocus; now: number; limit: number },
): Question[] {
  const available = entries.filter((e) => practice ? !e.check && (!focus || mistakeFocus(e.q) === focus) : e.due <= now);
  available.sort((a, b) => a.due - b.due || Number(!!a.check) - Number(!!b.check));
  const seen = new Set<string>();
  const result: Question[] = [];
  for (const { q } of available) {
    if (result.length >= limit) break;
    const key = questionKey(q);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(q);
  }
  return result;
}

export function mistakeFocusCounts(entries: readonly MistakeEntry[]): Record<MistakeFocus, number> {
  const counts: Record<MistakeFocus, number> = { dates: 0, order: 0, causes: 0 };
  const practice = selectMistakeRound(entries, { practice: true, now: 0, limit: Infinity });
  for (const q of practice) {
    const focus = mistakeFocus(q);
    if (focus) counts[focus]++;
  }
  return counts;
}
