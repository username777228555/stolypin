<script module lang="ts">
  import type { LessonState } from './progress';

  export interface LessonCheckCompletion {
    current: LessonState;
    previous: LessonState | null | undefined;
  }
</script>

<script lang="ts">
  import { CalendarClock } from '@lucide/svelte';
  import { kb } from '$lib/core/content/kb.svelte';
  import { motionOK, settings, systemReducedMotion } from '$lib/core/settings.svelte';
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
  let animateInk = $state(false);
  let stamped = false;

  $effect(() => {
    if (!completion || stamped) return;
    stamped = true;
    animateInk = motionOK() && !systemReducedMotion();
  });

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

<div class="lesson-check-summary" class:inking={animateInk && motionOK()}>
  <header class="lesson-result-title">
    <p class="eyebrow">
      {#if completion}
        <svg class="lesson-seal" viewBox="0 0 22 22" width="22" height="22" aria-hidden="true" focusable="false">
          <circle class="seal-rim" cx="11" cy="11" r="8.5" pathLength="1" />
          <circle class="seal-inner" cx="11" cy="11" r="6.3" />
          <path class="seal-check" d="m7.8 11 2.1 2.2 4.3-4.4" pathLength="1" />
        </svg>
      {/if}
      {stamp}
    </p>
    <h1>{title}</h1>
  </header>
  <div class="lesson-result-score">
    {#if completion}<span class="score-ink" aria-hidden="true"></span>{/if}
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
  .lesson-seal { flex: none; color: var(--accent); overflow: visible; }
  .lesson-seal circle, .lesson-seal path { fill: none; stroke: currentColor; }
  .seal-rim { stroke-width: 1.55; }
  .seal-inner { stroke-width: .7; opacity: .48; }
  .seal-check { stroke-width: 1.45; stroke-linecap: round; stroke-linejoin: round; }
  .lesson-check-summary.inking .lesson-seal { animation: seal-press 310ms cubic-bezier(.16, 1, .32, 1) both; }
  .lesson-check-summary.inking .seal-rim { animation: seal-rim 300ms ease-out both; }
  .lesson-check-summary.inking .seal-check { animation: seal-rim 220ms ease-out 105ms both; }
  @keyframes seal-press {
    0% { opacity: .15; transform: scale(1.34) rotate(-8deg); }
    65% { opacity: 1; transform: scale(.94) rotate(2deg); }
    100% { opacity: 1; transform: none; }
  }
  @keyframes seal-rim {
    from { stroke-dasharray: 1; stroke-dashoffset: 1; }
    to { stroke-dasharray: 1; stroke-dashoffset: 0; }
  }
  .lesson-result-title h1 { font-size: var(--text-2xl); line-height: 1.15; text-wrap: pretty; }
  .lesson-result-score {
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, .8fr) minmax(0, 1.2fr);
    gap: var(--sp-3);
    align-items: center;
    padding: var(--sp-2) var(--sp-3);
    border: 1px solid var(--line);
    border-radius: var(--r-md);
    background: var(--accent-soft);
  }
  .score-ink {
    position: absolute;
    inset-block: var(--sp-2);
    inset-inline-start: -1px;
    inline-size: 3px;
    border-radius: var(--r-full);
    background: var(--accent);
    opacity: .86;
    pointer-events: none;
    transform-origin: top;
  }
  .lesson-check-summary.inking .score-ink { animation: score-ink 280ms cubic-bezier(.22,.74,.19,1) 90ms both; }
  @keyframes score-ink {
    from { opacity: 0; transform: scaleY(0); }
    to { opacity: .86; transform: scaleY(1); }
  }
  @media (prefers-reduced-motion: reduce) {
    .lesson-check-summary.inking .lesson-seal,
    .lesson-check-summary.inking .seal-rim,
    .lesson-check-summary.inking .seal-check,
    .lesson-check-summary.inking .score-ink { animation: none; }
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
