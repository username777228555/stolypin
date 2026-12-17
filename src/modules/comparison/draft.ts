import type { ComparisonCase } from './cases';

export const FIELDS = ['thesis', 'a1', 'b1', 'a2', 'b2'] as const;
export type Field = (typeof FIELDS)[number];
export type Draft = Record<Field, string>;
export type DraftStep = 0 | 1 | 2;
export const MAX_ANSWER = 1200;

export interface StoredComparison {
  answers: Draft;
  step: DraftStep;
}

type KeyStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
type CaseKey = Pick<ComparisonCase, 'id' | 'revision'>;

export function emptyComparison(): StoredComparison {
  return { answers: { thesis: '', a1: '', b1: '', a2: '', b2: '' }, step: 0 };
}

export function comparisonDraftKey(task: CaseKey): string {
  return 'stolypin-comparison:' + task.id + ':' + task.revision;
}

export function decodeComparison(raw: string | null): StoredComparison {
  const clean = emptyComparison();
  if (!raw) return clean;
  try {
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== 'object' || !('answers' in data) || !('step' in data)) return clean;
    if (!data.answers || typeof data.answers !== 'object') return clean;
    const values = data.answers as Record<string, unknown>;
    for (const key of FIELDS) {
      if (typeof values[key] === 'string') clean.answers[key] = values[key].slice(0, MAX_ANSWER);
    }
    if (data.step === 1 || data.step === 2) clean.step = data.step;
  } catch {
    // Invalid local storage belongs to neither the learner nor the current case.
  }
  return clean;
}

export function filledFields(draft: Draft): number {
  return FIELDS.filter((key) => draft[key].trim().length > 0).length;
}

export function loadComparison(task: CaseKey, storage?: KeyStore): StoredComparison {
  try {
    return decodeComparison((storage ?? localStorage).getItem(comparisonDraftKey(task)));
  } catch {
    return emptyComparison();
  }
}

export function persistComparison(task: CaseKey, draft: StoredComparison, storage?: KeyStore): boolean {
  try {
    const ls = storage ?? localStorage;
    if (!filledFields(draft.answers)) ls.removeItem(comparisonDraftKey(task));
    else ls.setItem(comparisonDraftKey(task), JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}
