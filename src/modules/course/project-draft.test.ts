import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  canResumeProjectDraft,
  hasProjectWork,
  newProjectAttempt,
  parseProjectDraft,
  projectDocumentVersion,
  projectYear,
  type ProjectDraft,
} from './project-draft';
import { buildGenreOptions, type DocumentProject } from './projects';

const project: DocumentProject = {
  id: 'lesson:s0:doc0',
  lessonId: 'lesson',
  lessonTitle: 'Политика Александра II',
  lessonOrder: 1,
  period: 'c19',
  sectionIndex: 0,
  sectionTitle: 'Реформы',
  title: 'Документ',
  date: '1861',
  years: { primary: 1861, min: 1861, max: 1861 },
  genre: 'law',
  excerpt: 'Отрывок из исторического источника',
  clues: ['Слово-улика'],
  questions: [{ q: 'Какова цель документа?', a: 'Установить общую норму.' }],
  source: 'source',
};

function draft(): ProjectDraft {
  return {
    projectId: project.id,
    documentVersion: projectDocumentVersion(project),
    attempt: {
      ...newProjectAttempt(buildGenreOptions(project.genre, () => 0.3), 'c19'),
      step: 4,
      pickedGenre: 'law',
      yearInput: '1861',
      dateSubmitted: true,
      hintLevel: 1,
      showMarkers: false,
      momentDraft: 'Крестьянская реформа\nи её предпосылки.',
      criticismRevealed: true,
      momentChecks: [true, false],
      sourceChecks: [true, false, true],
      shownAnswers: { 0: true },
      taskGrades: { 0: false },
      conclusionDraft: 'Сопоставить со свидетельствами современников.',
      conclusionChecks: [false, true],
    },
  };
}

test('round-trips an unfinished project including revealed hints, self-scoring, and notes', () => {
  const saved = draft();
  const restored = parseProjectDraft(JSON.stringify(saved));
  assert.deepEqual(restored, saved);
  assert.ok(restored && canResumeProjectDraft(restored, project));
});

test('rejects re-used block IDs and changed sources, but not a renamed lesson', () => {
  const saved = draft();
  assert.ok(!canResumeProjectDraft(saved, { ...project, id: 'lesson:s0:doc1' }));
  assert.ok(!canResumeProjectDraft(saved, { ...project, excerpt: 'Другой отрывок' }));
  assert.ok(!canResumeProjectDraft(saved, { ...project, questions: [{ q: 'Другой вопрос', a: 'Другой ответ' }] }));
  assert.ok(!canResumeProjectDraft(saved, { ...project, clues: ['Другая подсказка'] }));
  assert.ok(canResumeProjectDraft(saved, { ...project, lessonTitle: 'Новый заголовок урока' }));
});

test('does not resume corrupt state, out-of-range task grades, or a locked step', () => {
  assert.equal(parseProjectDraft('not JSON'), null);
  assert.equal(parseProjectDraft(JSON.stringify({ ...draft(), attempt: { step: 5 } })), null);
  const unreadable = draft();
  unreadable.attempt.taskGrades[5] = true;
  assert.ok(!canResumeProjectDraft(unreadable, project));
  const locked = draft();
  locked.attempt.dateSubmitted = false;
  assert.ok(!canResumeProjectDraft(locked, project));
  const badPeriod = draft();
  badPeriod.attempt.givenPeriod = 'c18';
  assert.ok(!canResumeProjectDraft(badPeriod, project));
});

test('keeps the existing fingerprint and resumes both old guessed and new skipped undated drafts', () => {
  const undated = { ...project, date: 'Текст по публикации НИУ ВШЭ', years: undefined };
  const old = draft();
  old.documentVersion = projectDocumentVersion(undated);
  old.attempt.yearInput = '1981';
  assert.ok(canResumeProjectDraft(old, undated));
  const skipped = { ...old, attempt: { ...old.attempt, yearInput: '', pickedPeriod: '', givenPeriod: null } };
  assert.ok(canResumeProjectDraft(skipped, undated));
  assert.ok(!canResumeProjectDraft({ ...skipped, documentVersion: projectDocumentVersion(project) }, project));
});

test('an untouched or now-empty attempt does not create a draft; a hint or partial date entry does', () => {
  const empty = newProjectAttempt(buildGenreOptions(project.genre, () => 0.3), 'c19');
  assert.ok(!hasProjectWork(empty));
  assert.equal(parseProjectDraft(JSON.stringify({ ...draft(), attempt: empty })), null);
  assert.ok(hasProjectWork({ ...empty, hintLevel: 1 }));
  assert.ok(hasProjectWork({ ...empty, yearInput: '18' }));
  assert.equal(projectYear('18'), null);
  assert.equal(projectYear(' 1861 '), 1861);
});
