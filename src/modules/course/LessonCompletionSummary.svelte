<script module lang="ts">
  import type { LessonState } from './progress';

  export interface LessonCheckCompletion {
    current: LessonState;
    previous: LessonState | null | undefined;
  }
</script>

<script lang="ts">
  import { CalendarClock, CircleCheck } from '@lucide/svelte';
  import { kb } from '$lib/core/content/kb.svelte';
  import { settings } from '$lib/core/settings.svelte';
  import { formatDuration } from '$lib/core/utils/format';
  import CourseFinishActions, { type CourseFinishStep } from './CourseFinishActions.svelte';
  import { duePlan } from './progress';
  import { epochExamState } from './epoch-exam-store';
  import { computeOlympiadPlan, type EpochRoadmap } from './olymp-plan';
  import { pickStudyFocus } from './study-focus';

  interface Props {
    lessonId: string;
    title: string;
    completion: LessonCheckCompletion | null;
    points: number;
    correct: number;
    total: number;
    elapsed: number;
    xp: number;
  }
  let { lessonId, title, completion, points, correct, total, elapsed, xp }: Props = $props();
  const lesson = $derived(kb.lessons.find((item) => item.id === lessonId));
  const period = $derived(lesson && kb.periodById.get(lesson.period)?.short);
  let progress: EpochRoadmap | undefined = $state();
  let next: CourseFinishStep | null = $state(null);
  let routeReady = $state(false);

  const stamp = $derived.by(() => {
    if (!completion || completion.previous === undefined) return 'Проверка завершена';
    if (!completion.previous?.done) return 'Урок пройден';
    return completion.current.step > completion.previous.step ? 'Повторение зачтено' : 'Повторение записано';
  });

  $effect(() => {
    if (!completion) return;
    const goal = settings.olympiad;
    const scope = lesson?.period;
    let active = true;
    routeReady = false;
    Promise.all([duePlan(), epochExamState()]).then(([course, exams]) => {
      if (!active) return;
      const roadmap = computeOlympiadPlan({ goal, periods: kb.periods, lessons: kb.lessons, state: course.state, exams });
      progress = roadmap.roadmaps.find((item) => item.periodId === scope);
      // The newly available checkpoint is worth making visible here. It remains optional.
      const milestone = progress?.examStatus === 'ready' ? progress : roadmap.activeEpoch;
      const step = pickStudyFocus({
        reviews: course.due, next: course.next, epoch: milestone, phase: roadmap.phase, state: course.state,
      });
      if (step?.kind === 'exam') next = {
        title: `Рубежный зачёт: ${step.epoch.short}`,
        detail: 'Основные уроки пройдены. Зачёт по желанию.',
        action: 'К зачёту', href: `/course/exam/${step.epoch.periodId}`,
      };
      else if (step?.kind === 'sprint') next = {
        title: 'Закрепите изученное перед туром', detail: 'Повторите даты и понятия.',
        action: 'К карточкам', href: '/cards',
      };
      else if (step) next = {
        title: step.lesson.title,
        detail: step.kind === 'review' ? 'Пора вернуться к этому уроку.' : kb.periodById.get(step.lesson.period)?.short,
        action: step.kind === 'review' ? 'Повторить урок' : step.opened === undefined ? 'Следующий урок' : 'Продолжить урок',
        href: `/lesson/${step.lesson.id}`,
      };
      else next = null;
    }).catch(() => {
      if (active) next = null;
    }).finally(() => {
      if (active) routeReady = true;
    });
    return () => { active = false; };
  });
</script>

<div class="lesson-check-summary">
  <header class="lesson-result-title">
    <p class="eyebrow"><CircleCheck size={16} aria-hidden="true" /> {stamp}</p>
    <h1>{title}</h1>
  </header>
  <div class="lesson-result-score">
    <div class="score-number num"><strong>{Math.round(points / total * 100)}%</strong><small>от максимума</small></div>
    <div class="score-detail">
      <strong>Без ошибок: {correct} из {total}</strong>
      <small>{formatDuration(elapsed)} · +{xp} опыта</small>
    </div>
  </div>
  {#if completion}
    <div class="lesson-result-progress">
      {#if progress}
        <p><strong>{progress.short}</strong> · {progress.coreDone} из {progress.coreTotal} основных уроков</p>
      {:else if period}
        <p><strong>{period}</strong></p>
      {/if}
      <p class="lesson-next">
        <CalendarClock size={16} aria-hidden="true" />
        <span>{completion.current.due
          ? `Повторение ${new Date(completion.current.due).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}`
          : 'Все запланированные повторения пройдены'}</span>
      </p>
    </div>
  {/if}
  <CourseFinishActions step={next} waiting={!routeReady} />
</div>

<style>
  .lesson-check-summary { width: 100%; display: grid; gap: var(--sp-2); text-align: left; overflow-wrap: anywhere; }
  .lesson-result-title { display: grid; gap: var(--sp-1); }
  .lesson-result-title p { display: flex; gap: var(--sp-1); align-items: center; color: var(--accent); }
  .lesson-result-title p :global(svg) { flex: none; }
  .lesson-result-title h1 { font-size: var(--text-2xl); line-height: 1.15; text-wrap: pretty; }
  .lesson-result-score {
    display: grid;
    grid-template-columns: minmax(0, .8fr) minmax(0, 1.2fr);
    gap: var(--sp-3);
    align-items: center;
    padding: var(--sp-2) var(--sp-3);
    border: 1px solid var(--line);
    border-radius: var(--r-md);
    background: var(--accent-soft);
  }
  .score-number { display: grid; }
  .score-number strong { color: var(--accent); font-family: var(--font-display); font-size: var(--text-2xl); line-height: 1; }
  .score-number small, .score-detail small { color: var(--ink-2); font-size: var(--text-xs); line-height: 1.3; }
  .score-detail { display: grid; align-content: center; gap: 2px; font-size: var(--text-sm); line-height: 1.32; }
  .lesson-result-progress { display: grid; gap: var(--sp-1); font-size: var(--text-xs); line-height: 1.4; color: var(--ink-2); }
  .lesson-result-progress strong { color: var(--ink); }
  .lesson-next { display: flex; gap: var(--sp-1); align-items: flex-start; }
  .lesson-next :global(svg) { flex: none; color: var(--accent); }
</style>
