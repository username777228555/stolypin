import { RUBRIC, type Criterion, type OralTopic } from './topics';
import { decodeOralTiming, type OralTiming } from './timing';

const FIELDS = ['notes', 'jury', 'participant', 'ownQuestion'] as const;
export type OralField = (typeof FIELDS)[number];
export type OralStep = 0 | 1 | 2 | 3 | 4;
export const MAX_NOTES = 2800;

export interface OralDraft {
  fields: Record<OralField, string>;
  step: OralStep;
  marks: Partial<Record<Criterion, number>>;
  timing?: OralTiming;
}
type Key = Pick<OralTopic, 'id' | 'revision'> & { timed?: boolean };
type KeyStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function emptyOralDraft(): OralDraft {
  return { fields: { notes: '', jury: '', participant: '', ownQuestion: '' }, step: 0, marks: {} };
}
export function oralDraftKey(topic: Key): string {
  return 'stolypin-oral:' + topic.id + ':' + topic.revision + (topic.timed ? ':timed' : '');
}

export function parseMark(value: string, maximum: number): number | undefined {
  if (!/^\d+$/.test(value.trim())) return undefined;
  const number = Number(value.trim());
  return Number.isFinite(number) ? Math.min(number, maximum) : undefined;
}

export function selfPoints(marks: OralDraft['marks']): { entered: number; total: number } {
  let entered = 0;
  let total = 0;
  for (const criterion of RUBRIC) {
    const value = marks[criterion.id];
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > criterion.max) continue;
    entered++;
    total += value;
  }
  return { entered, total };
}

export function hasOralDraft(draft: OralDraft): boolean {
  return draft.timing !== undefined || draft.step !== 0 || FIELDS.some((key) => draft.fields[key].trim().length > 0) || selfPoints(draft.marks).entered > 0;
}

export function decodeOralDraft(raw: string | null): OralDraft {
  const clean = emptyOralDraft();
  if (!raw) return clean;
  try {
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== 'object') return clean;
    if ('fields' in data && data.fields && typeof data.fields === 'object') {
      const guessed = data.fields as Record<string, unknown>;
      for (const field of FIELDS) if (typeof guessed[field] === 'string') clean.fields[field] = guessed[field].slice(0, MAX_NOTES);
    }
    if ('step' in data && (data.step === 1 || data.step === 2 || data.step === 3 || data.step === 4)) clean.step = data.step;
    if ('timing' in data) {
      const timing = decodeOralTiming(data.timing);
      if (timing) clean.timing = timing;
    }
    if ('marks' in data && data.marks && typeof data.marks === 'object') {
      const guessed = data.marks as Record<string, unknown>;
      for (const item of RUBRIC) {
        const value = guessed[item.id];
        if (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= item.max) clean.marks[item.id] = value;
      }
    }
  } catch {
    // Invalid local storage is ignored, never used as instructions or content.
  }
  return clean;
}

export function loadOralDraft(topic: Key, storage?: KeyStore): OralDraft {
  try {
    return decodeOralDraft((storage ?? localStorage).getItem(oralDraftKey(topic)));
  } catch {
    return emptyOralDraft();
  }
}

export function saveOralDraft(topic: Key, value: OralDraft, storage?: KeyStore): boolean {
  try {
    const ls = storage ?? localStorage;
    if (hasOralDraft(value)) ls.setItem(oralDraftKey(topic), JSON.stringify(value));
    else ls.removeItem(oralDraftKey(topic));
    return true;
  } catch {
    return false;
  }
}
