import type { Question } from '$lib/core/content/schema';
import { hashString, mulberry32, sample } from '$lib/core/utils/random';

export const SHORT_TIME_MS = 45_000;
export const OPEN_TIME_MS = 300_000;
export const MAX_SHORT = 12;
export const MAX_OPEN = 4;
export const PAPER_TIMING_VERSION = 1;

type QuizPool = { period?: string; questions: readonly Question[] };
export type PaperKind = 'variant' | 'organizer';
export type TimingBasis = 'estimate' | 'organizer';
export interface OriginalTiming {
  minutes: number;
  sourceLabel: string;
  sourceUrl: string;
  /** True when the local version transfers the original timed paper, not just selected tasks. */
  complete: boolean;
}
export interface PaperTiming {
  limitMs: number;
  basis: TimingBasis;
  original?: OriginalTiming;
}

export function estimateTiming(questions: readonly Pick<Question, 'type'>[]): PaperTiming {
  const limitMs = questions.reduce((ms, q) => ms + (q.type === 'open' ? OPEN_TIME_MS : SHORT_TIME_MS), 0);
  return { limitMs, basis: 'estimate' };
}

export function paperCounts(questions: readonly Pick<Question, 'type'>[]): { short: number; open: number } {
  const open = questions.filter((q) => q.type === 'open').length;
  return { short: questions.length - open, open };
}

// Local consistency check, not an authenticity signature. Key order is independent of parsing.
const marks = new WeakMap<object, string>();
function questionMark(q: Question): string {
  const prior = marks.get(q);
  if (prior) return prior;
  const fields = Object.entries(q).sort(([x], [y]) => x < y ? -1 : x > y ? 1 : 0);
  const mark = hashString(JSON.stringify(fields)).toString(16);
  marks.set(q, mark);
  return mark;
}

export function questionSetId(questions: readonly Question[]): string {
  return `${questions.length}-${hashString(questions.map(questionMark).join(',')).toString(16)}`;
}

type VerifiedOriginal = OriginalTiming & { pack: string; version: string; stamp: string };
const FROM_HSE = 'Задания НИУ ВШЭ, 11 класс, заключительный этап';
const FROM_VSOSH = 'Требования ЦПМК, история, второй тур';
const hse = (year: number, stamp: string, url: string): VerifiedOriginal => ({
  pack: `olymp-vp-${year}-final-11`, version: year === 2025 ? '1.1.0' : '1.0.0', stamp,
  minutes: 120, sourceLabel: FROM_HSE, sourceUrl: url, complete: true,
});
const vsosh = (year: number, stage: 'final' | 'region', stamp: string, url: string): VerifiedOriginal => ({
  pack: `olymp-vsosh-${year}-${stage}-9-11`, version: year === 2023 ? '1.1.0' : '1.2.0', stamp,
  minutes: 180, sourceLabel: FROM_VSOSH, sourceUrl: url, complete: false,
});
// Exact archived editions (including resolved local assets). Partial tours retain their own estimate;
// an original's time is reference only.
const ORIGINALS: ReadonlyMap<string, VerifiedOriginal> = new Map([
  ['q-vp-2023-final-11', hse(2023, '20-a73036a9', 'https://olymp.hse.ru/mirror/pubs/share/816231813.pdf')],
  ['q-vp-2024-final-11', hse(2024, '17-cebde325', 'https://olymp.hse.ru/mirror/pubs/share/898010983')],
  ['q-vp-2025-final-11', hse(2025, '15-518979b3', 'https://olymp.hse.ru/mirror/pubs/share/1016945562.pdf')],
  ['q-vp-2026-final-11', hse(2026, '26-a7deda1a', 'https://olymp.hse.ru/mirror/pubs/share/1126245109.pdf')],
  ['q-vsosh-2023-final-9-11-tur2', vsosh(2023, 'final', '27-1f7e2583', 'https://vso.edsoo.ru/public.php/dav/files/YNHpqpzX2EH2Ygg')],
  ['q-vsosh-2024-final-9-11-tur2', vsosh(2024, 'final', '31-c84b22b8', 'https://vso.edsoo.ru/public.php/dav/files/zX7iA2C2djERoZW')],
  ['q-vsosh-2024-region-9-11-tur2', vsosh(2024, 'region', '33-758ec27', 'https://vso.edsoo.ru/public.php/dav/files/eYYmJbR9Sit69Q8')],
]);

export function organizerPaperTiming(quiz: QuizPool & { id: string; pack: string }, version: string | undefined): PaperTiming {
  const known = ORIGINALS.get(quiz.id);
  if (!known || known.pack !== quiz.pack || known.version !== version || known.stamp !== questionSetId(quiz.questions)) {
    return estimateTiming(quiz.questions);
  }
  const { minutes, sourceLabel, sourceUrl, complete } = known;
  const original = { minutes, sourceLabel, sourceUrl, complete };
  return complete ? { limitMs: minutes * 60_000, basis: 'organizer', original } : { ...estimateTiming(quiz.questions), original };
}

export function variantPlan(quizzes: readonly QuizPool[], periods: readonly string[], seed: number) {
  const selected = new Set(periods);
  const pool = quizzes.filter((q) => !selected.size || (q.period && selected.has(q.period))).flatMap((q) => q.questions);
  const rnd = mulberry32(seed);
  const questions = [
    ...sample(pool.filter((q) => q.type !== 'open'), MAX_SHORT, rnd),
    ...sample(pool.filter((q) => q.type === 'open'), MAX_OPEN, rnd),
  ];
  return { questions, ...paperCounts(questions), timing: estimateTiming(questions), stamp: questionSetId(questions) };
}

export function randomVariantSeed(): number {
  return Math.floor(Math.random() * 0x1_0000_0000);
}

export function seedFromQuery(value: string | null): number | undefined {
  if (value === null || !/^\d{1,10}$/.test(value)) return undefined;
  const seed = Number(value);
  return seed <= 0xffff_ffff ? seed : undefined;
}

export type PaperMode = 'timed' | 'untimed' | 'legacy';
export function paperMode(meta?: Record<string, unknown>): PaperMode {
  if (meta?.timingVersion !== PAPER_TIMING_VERSION) return 'legacy';
  if (meta.variantMode === 'timed' && typeof meta.timeLimitMs === 'number' && meta.timeLimitMs > 0) return 'timed';
  if (meta.variantMode === 'untimed') return 'untimed';
  return 'legacy';
}

/** Provenance only; historical ResultRow score/total/ref and tables stay unchanged. */
export function paperResultMeta(timing: PaperTiming | undefined, timedOut: boolean, questionSet: string) {
  return {
    timingVersion: PAPER_TIMING_VERSION,
    variantMode: timing ? 'timed' : 'untimed',
    questionSet,
    ...(timing ? { timeLimitMs: timing.limitMs, timingBasis: timing.basis, timedOut } : {}),
  };
}

/** A deadline is independent of callback frequency. A sleeping WebView also advances wall time. */
export function startQuizClock(limitMs: number, wall = Date.now, mono = () => performance.now()) {
  const start = wall();
  const monotonicStart = mono();
  let elapsed = 0;
  return {
    read() {
      elapsed = Math.max(elapsed, wall() - start, mono() - monotonicStart);
      return {
        elapsed: limitMs > 0 ? Math.min(elapsed, limitMs) : elapsed,
        remaining: limitMs > 0 ? Math.max(0, limitMs - elapsed) : undefined,
        expired: limitMs > 0 && elapsed >= limitMs,
      };
    },
  };
}

export function countdown(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  const pad = (x: number) => String(x).padStart(2, '0');
  if (seconds >= 3600) return `${Math.floor(seconds / 3600)}:${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`;
  return `${Math.floor(seconds / 60)}:${pad(seconds % 60)}`;
}
