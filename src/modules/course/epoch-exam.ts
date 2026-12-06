/**
 * Optional, skippable, ZERO-REPETITION «Рубежный зачёт эпохи» — full olympiad checkpoint at the end of an epoch.
 *
 * Key guarantees:
 *  1. Strictly excludes every question from the epoch's lessons (`lesson.quiz`, `warmup`, `sections[].check`)
 *     AND prioritizes entities the student has not yet answered (`seenEntityIds`).
 *  2. Substantial olympiad weight: 18 diverse fresh questions + up to 2 fresh blind primary sources from the epoch.
 *  3. Completely optional: can be skipped at any moment (`status: 'skipped'`) without blocking progression.
 */
import type { LessonItem, Question, QuizItem } from '$lib/core/content/schema';
import type { GeneratedQuestion } from '$lib/core/content/questions';
import type { DocumentProject } from './projects';
import { shuffle, type Rng } from '$lib/core/utils/random';

export type EpochExamStatus = 'passed' | 'skipped';

export interface EpochExamRecord {
  status: EpochExamStatus;
  score?: number;
  total?: number;
  ts: number;
}

export type EpochExamMap = Record<string, EpochExamRecord>;

export interface EpochExamSpec {
  periodId: string;
  questions: (Question | GeneratedQuestion)[];
  /** Up to 2 fresh blind primary sources from the epoch (strictly preferring unsolved). */
  documents: DocumentProject[];
  /** Convenience alias for the first blind document (backwards compatible). */
  document?: DocumentProject;
  /** Number of lesson prompts excluded to guarantee zero repetition. */
  excludedPromptsCount: number;
}

export function normalizePrompt(text: string): string {
  return text
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[«»"'.,!?;:()\[\]—–-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Collects normalized prompts of every question already present in an epoch's lessons. */
export function extractEpochLessonPrompts(lessons: readonly LessonItem[], periodId: string): Set<string> {
  const out = new Set<string>();
  for (const l of lessons) {
    if (l.period !== periodId) continue;
    for (const q of l.quiz) out.add(normalizePrompt(q.prompt + (q.excerpt ?? '')));
    for (const q of l.warmup ?? []) out.add(normalizePrompt(q.prompt + (q.excerpt ?? '')));
    for (const sec of l.sections) {
      for (const q of sec.check ?? []) out.add(normalizePrompt(q.prompt + (q.excerpt ?? '')));
    }
  }
  return out;
}

export interface BuildEpochExamInput {
  periodId: string;
  lessons: readonly LessonItem[];
  /** Curated pack quizzes for this period (e.g., olympiad probe / thematic questions). */
  packQuizzes: readonly QuizItem[];
  /** Freshly generated candidate questions for this period (oversampled pool, e.g. 60+). */
  generatedPool: readonly GeneratedQuestion[];
  /** Entity IDs the user has already answered in db.answers for this period. */
  seenEntityIds?: ReadonlySet<string>;
  /** Documents from this period (for blind WSOSh source-attribution checks). */
  documents?: readonly DocumentProject[];
  /** Document IDs already solved by the user in «Исторический проект». */
  solvedDocIds?: ReadonlySet<string>;
  count?: number;
  docCount?: number;
  rng?: Rng;
}

/**
 * Pure builder for a full-weight epoch checkpoint:
 *  - Excludes every question whose normalized prompt+excerpt matches ANY lesson quiz/warmup/check
 *    in the epoch (hard guarantee: zero repetition with lessons).
 *  - Strictly prefers questions whose `entity` is NOT in `seenEntityIds`.
 *  - Balances curated pack quiz questions (non-open) + fresh generated questions across skills.
 *  - Picks up to `docCount` (default 2) distinct fresh unsolved blind documents from the epoch.
 */
export function buildEpochExam(input: BuildEpochExamInput): EpochExamSpec {
  const {
    periodId,
    lessons,
    packQuizzes,
    generatedPool,
    seenEntityIds = new Set<string>(),
    documents = [],
    solvedDocIds = new Set<string>(),
    count = 18,
    docCount = 2,
    rng = Math.random,
  } = input;

  const lessonPrompts = extractEpochLessonPrompts(lessons, periodId);
  const pickedKeys = new Set<string>();
  const pickedEntities = new Set<string>();
  const freshTier: (Question | GeneratedQuestion)[] = [];
  const fallbackTier: (Question | GeneratedQuestion)[] = [];

  const consider = (q: Question | GeneratedQuestion) => {
    const key = normalizePrompt(q.prompt + (q.excerpt ?? ''));
    if (!key || lessonPrompts.has(key) || pickedKeys.has(key)) return;
    const entity = 'entity' in q ? q.entity : undefined;
    if (entity && pickedEntities.has(entity)) return;
    pickedKeys.add(key);
    if (entity) pickedEntities.add(entity);
    if (!entity || !seenEntityIds.has(entity)) freshTier.push(q);
    else fallbackTier.push(q);
  };

  // Curated pack quiz questions (olympiad formats, excluding lengthy open essays).
  const curated = shuffle(
    packQuizzes
      .filter((qz) => qz.period === periodId)
      .flatMap((qz) => qz.questions.map((q) => ({ ...q, period: periodId } as GeneratedQuestion)))
      .filter((q) => q.type !== 'open'),
    rng,
  );
  for (const q of curated.slice(0, Math.ceil(count / 2) + 3)) consider(q);

  // Fresh generated questions (persons, dates, terms, culture, chronology, sources).
  for (const q of shuffle([...generatedPool], rng)) consider(q);

  const questions = [...shuffle(freshTier, rng), ...shuffle(fallbackTier, rng)].slice(0, count);

  // Pick up to `docCount` distinct blind documents from this epoch (preferring unsolved & different lessons).
  const periodDocs = documents.filter((d) => d.period === periodId);
  const unsolvedDocs = shuffle(
    periodDocs.filter((d) => !solvedDocIds.has(d.id)),
    rng,
  );
  const solvedDocs = shuffle(
    periodDocs.filter((d) => solvedDocIds.has(d.id)),
    rng,
  );
  const pickedDocs: DocumentProject[] = [];
  const usedLessonIds = new Set<string>();
  for (const pool of [unsolvedDocs, solvedDocs]) {
    // First pass: prefer distinct lessons so two blind documents don't come from the same topic.
    for (const d of pool) {
      if (pickedDocs.length >= docCount) break;
      if (pickedDocs.some((x) => x.id === d.id)) continue;
      if (!usedLessonIds.has(d.lessonId)) {
        pickedDocs.push(d);
        usedLessonIds.add(d.lessonId);
      }
    }
    // Second pass: fill remaining slots if epoch has documents only in 1 lesson.
    for (const d of pool) {
      if (pickedDocs.length >= docCount) break;
      if (pickedDocs.some((x) => x.id === d.id)) continue;
      pickedDocs.push(d);
    }
  }

  return {
    periodId,
    questions,
    documents: pickedDocs,
    document: pickedDocs[0],
    excludedPromptsCount: lessonPrompts.size,
  };
}
