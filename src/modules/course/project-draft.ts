import { z } from 'zod';
import { SOURCE_GENRES } from '$lib/core/content/schema';
import type { SourceGenre } from './blocks/genres';
import {
  CONCLUSION_CRITERIA,
  MOMENT_CRITERIA,
  resolveProjectTasks,
  SOURCE_CRITERIA,
  type DocumentProject,
} from './projects';

/**
 * One draft stays in this browser/WebView, not in IndexedDB kv: the latter is
 * included in manual exports and the Android/Google progress backup.
 */
export const PROJECT_DRAFT_KEY = 'stolypin-project-draft-v1';

const genre = z.enum(SOURCE_GENRES);
const step = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]);
const taskFlags = z.record(z.string().regex(/^(0|[1-9]\d*)$/), z.boolean());

const attemptSchema = z.object({
  step,
  givenPeriod: z.string().nullable(),
  genreOptions: z.array(genre).length(5),
  pickedGenre: genre.nullable(),
  pickedPeriod: z.string(),
  yearInput: z.string(),
  hintLevel: z.number().int().min(0).max(2),
  dateSubmitted: z.boolean(),
  showMarkers: z.boolean(),
  momentDraft: z.string(),
  criticismRevealed: z.boolean(),
  momentChecks: z.array(z.boolean()).length(MOMENT_CRITERIA.length),
  sourceChecks: z.array(z.boolean()).length(SOURCE_CRITERIA.length),
  shownAnswers: taskFlags,
  taskGrades: taskFlags,
  conclusionDraft: z.string(),
  conclusionChecks: z.array(z.boolean()).length(CONCLUSION_CRITERIA.length),
});

const draftSchema = z.object({
  projectId: z.string().min(1),
  documentVersion: z.string().min(1),
  attempt: attemptSchema,
});

export type ProjectStep = z.infer<typeof step>;
export type ProjectAttempt = z.infer<typeof attemptSchema>;
export type ProjectDraft = z.infer<typeof draftSchema>;

export function newProjectAttempt(genreOptions: SourceGenre[] = [], givenPeriod: string | null = null): ProjectAttempt {
  return {
    step: 1,
    givenPeriod,
    genreOptions,
    pickedGenre: null,
    pickedPeriod: '',
    yearInput: '',
    hintLevel: 0,
    dateSubmitted: false,
    showMarkers: true,
    momentDraft: '',
    criticismRevealed: false,
    momentChecks: MOMENT_CRITERIA.map(() => false),
    sourceChecks: SOURCE_CRITERIA.map(() => false),
    shownAnswers: {},
    taskGrades: {},
    conclusionDraft: '',
    conclusionChecks: CONCLUSION_CRITERIA.map(() => false),
  };
}

export function projectYear(input: string): number | null {
  const clean = input.trim();
  if (!/^\d{3,4}$/.test(clean)) return null;
  const n = Number(clean);
  return n >= 800 && n <= 2030 ? n : null;
}

export function hasProjectWork(attempt: ProjectAttempt): boolean {
  // Later steps and their fields cannot be reached without the first attribution actions.
  return Boolean(attempt.pickedGenre || attempt.pickedPeriod || attempt.yearInput.trim() || attempt.hintLevel);
}

/** IDs include block indexes; identical IDs after a content update need not mean identical documents. */
export function projectDocumentVersion(project: DocumentProject): string {
  return JSON.stringify([
    project.period, project.title, project.author, project.date, project.years, project.genre,
    project.excerpt, project.moment, project.about, project.clues,
    resolveProjectTasks(project).map(({ q, a }) => [q, a]), project.source,
  ]);
}

export function parseProjectDraft(raw: string): ProjectDraft | null {
  try {
    const value = draftSchema.safeParse(JSON.parse(raw));
    return value.success && hasProjectWork(value.data.attempt) ? value.data : null;
  } catch {
    return null;
  }
}

export function canResumeProjectDraft(draft: ProjectDraft, project: DocumentProject): boolean {
  if (draft.projectId !== project.id || draft.documentVersion !== projectDocumentVersion(project)) return false;
  const a = draft.attempt;
  if (new Set(a.genreOptions).size !== 5 || !a.genreOptions.includes(project.genre)) return false;
  if (a.pickedGenre !== null && !a.genreOptions.includes(a.pickedGenre)) return false;
  if (a.givenPeriod !== null && a.givenPeriod !== project.period) return false;
  // Without a date key, the same saved flag only means the source details were revealed.
  if (a.dateSubmitted && project.years && (projectYear(a.yearInput) === null || (!a.givenPeriod && !a.pickedPeriod))) return false;
  if (a.step >= 2 && (!a.dateSubmitted || a.pickedGenre === null)) return false;
  if (a.step >= 3 && !a.criticismRevealed) return false;

  const tasks = resolveProjectTasks(project);
  if (Object.keys(a.shownAnswers).some((i) => Number(i) >= tasks.length)) return false;
  if (Object.keys(a.taskGrades).some((i) => !a.shownAnswers[i])) return false;
  return a.step < 4 || tasks.every((_, i) => a.taskGrades[i] !== undefined);
}
