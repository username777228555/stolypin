import { ORAL_FORMAT } from './topics';

const PREPARATION_MS = ORAL_FORMAT.preparationMinutes * 60_000;
const SPEECH_MS = ORAL_FORMAT.speechMinutes * 60_000;
const ROUND_MS = ORAL_FORMAT.speechAndAnswersMinutes * 60_000;

export interface OralTiming {
  preparationAt: number;
  roundAt?: number;
}

function safeStamp(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export function decodeOralTiming(candidate: unknown): OralTiming | undefined {
  if (typeof candidate !== 'object' || !candidate || !('preparationAt' in candidate) || !safeStamp(candidate.preparationAt)) return undefined;
  const preparationAt = candidate.preparationAt;
  const roundAt = 'roundAt' in candidate ? candidate.roundAt : undefined;
  return safeStamp(roundAt) && roundAt >= preparationAt ? { preparationAt, roundAt } : { preparationAt };
}

function remaining(start: number, limit: number, now: number): number {
  return Math.max(0, limit - Math.max(0, now - start));
}

export function readOralTiming(timing: OralTiming | undefined, now: number) {
  const preparation = timing === undefined ? undefined : remaining(timing.preparationAt, PREPARATION_MS, now);
  const started = timing?.roundAt;
  return {
    preparation,
    speech: started === undefined ? undefined : remaining(started, SPEECH_MS, now),
    round: started === undefined ? undefined : remaining(started, ROUND_MS, now),
  };
}
