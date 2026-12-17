<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { fly, scale } from 'svelte/transition';
  import { X, Check, ArrowRight, Timer, RotateCcw } from '@lucide/svelte';
  import IconButton from '$lib/design/components/IconButton.svelte';
  import Button from '$lib/design/components/Button.svelte';
  import ProgressRing from '$lib/design/components/ProgressRing.svelte';
  import Ornament from '$lib/design/components/Ornament.svelte';
  import EmptyState from '$lib/design/components/EmptyState.svelte';
  import Badge from '$lib/design/components/Badge.svelte';
  import { QUESTION_COMPONENTS } from '$lib/components/questions/registry';
  import { QUESTION_TYPE_LABELS } from '$lib/core/content/schema';
  import QuestionImage from '$lib/components/questions/QuestionImage.svelte';
  import { buildQuiz, type QuizSpec } from './sources';
  import { countdown, estimateTiming, paperResultMeta, startQuizClock, type PaperTiming } from './paper-timing';
  import { noteAnswer } from './mistakes';
  import QuizReview from './QuizReview.svelte';
  import QuizSkillLoss from './QuizSkillLoss.svelte';
  import { courseState, lessonFinished } from '$lib/modules/course/progress';
  import LessonCompletionSummary, { type LessonCheckCompletion } from '$lib/modules/course/LessonCompletionSummary.svelte';
  import { kb } from '$lib/core/content/kb.svelte';
  import { logAnswer, skillOf } from '$lib/core/mastery';
  import { whyQuestion, type GeneratedQuestion } from '$lib/core/content/questions';
  import { router, navigate } from '$lib/core/router.svelte';
  import { toast } from '$lib/core/ui.svelte';
  import { record, saveResult } from '$lib/core/progress.svelte';
  import { haptic } from '$lib/core/platform';
  import { burst } from '$lib/design/confetti';
  import { formatDuration, pluralN } from '$lib/core/utils/format';
  import { richText } from '$lib/core/utils/text';

  let spec = $state<QuizSpec | null>(null);
  let loading = $state(true);
  let index = $state(0);
  let revealed = $state(false);
  let scores = $state<number[]>([]);
  let finished = $state(false);
  let elapsed = $state(0);
  let timeLimit = $state(0);
  let actualTiming = $state<PaperTiming | undefined>();
  let timedOut = $state(false);
  let clock: ReturnType<typeof startQuizClock> | undefined;
  let tick: ReturnType<typeof setInterval> | undefined;
  let disposed = false;
  // Only for the current attempt: answers are not written to the progress log or the mistakes queue.
  let given = $state<(string | undefined)[]>([]);
  let guesses = $state<boolean[]>([]);

  onMount(async () => {
    const nextSpec = await buildQuiz(router.query);
    if (disposed) return;
    spec = nextSpec;
    loading = false;
    if (!spec?.questions.length) return;
    actualTiming = spec.exam ? (spec.timing ?? estimateTiming(spec.questions)) : undefined;
    timeLimit = actualTiming?.limitMs ?? 0;
    clock = startQuizClock(timeLimit);
    tick = setInterval(refreshClock, 250);
    document.addEventListener('visibilitychange', refreshClock);
    window.addEventListener('focus', refreshClock);
    window.addEventListener('pageshow', refreshClock);
  });
  onDestroy(() => {
    disposed = true;
    clearInterval(tick);
    document.removeEventListener('visibilitychange', refreshClock);
    window.removeEventListener('focus', refreshClock);
    window.removeEventListener('pageshow', refreshClock);
    commit();
  });

  // Background intervals may be throttled; actions check the same absolute deadline too.
  function refreshClock(): boolean {
    const now = clock?.read();
    if (disposed || finished || !now) return false;
    elapsed = now.elapsed;
    if (!now.expired) return true;
    void finish(true);
    return false;
  }

  function close() {
    if (clock && !finished && !refreshClock()) return;
    router.back('/quiz');
  }

  const current = $derived(spec?.questions[index]);
  const currentImage = $derived(current ? kb.questionImage(current) : undefined);
  const QC = $derived(current ? QUESTION_COMPONENTS[current.type] : null);
  const lastScore = $derived(scores[index] ?? 0);
  const correctCount = $derived(scores.filter((s) => s >= 0.999).length);
  const points = $derived(scores.reduce((a, b) => a + b, 0));

  /** A right answer marked «Угадал»: half a point in the quiz, a mistake for the schedule and the knowledge map. */
  const GUESS = 0.5;
  const guessed = $derived(guesses[index]);
  // The answer waits here until «Далее» (or leaving the quiz), so «Угадал» can still change it.
  let pending: { q: GeneratedQuestion; score: number } | null = null;
  let warnedMistakeQueue = false;

  function submit(score: number, answer?: string) {
    if (revealed || !refreshClock()) return;
    scores[index] = score;
    revealed = true;
    guesses[index] = false;
    given[index] = answer;
    if (current) pending = { q: current as GeneratedQuestion, score };
    haptic(score >= 0.999 ? 'success' : score > 0 ? 'tap' : 'error');
  }

  function guess() {
    if (!pending || !refreshClock()) return;
    pending.score = scores[index] = GUESS;
    guesses[index] = true;
  }

  /** Every answer goes to the log («Карта знаний») and to the mistakes schedule. */
  function commit() {
    if (!spec || !pending) return;
    const { q, score } = pending;
    pending = null;
    if (spec.mistakeQuick) return;
    const pid = q.period ?? spec.period ?? (q.entity ? periodOfEntity(q.entity) : undefined);
    const src = spec.ref.split(':')[0];
    // A due delayed check is logged as 'check': those answers are the «удержание» of the knowledge map.
    const log = (asCheck: boolean) => logAnswer({ period: pid, skill: skillOf(q), entity: q.entity, type: q.type, score, src: asCheck ? 'check' : src });
    void noteAnswer(q, score >= 0.999).then((was) => log(was === 'check'), (error) => {
      console.warn('quiz mistake schedule:', error);
      if (!warnedMistakeQueue) {
        warnedMistakeQueue = true;
        toast('Не удалось обновить очередь ошибок. Тест можно продолжить.', 'error');
      }
      log(false);
    });
  }

  async function next() {
    if (!spec || !revealed || !refreshClock()) return;
    commit();
    if (index + 1 >= spec.questions.length) return finish();
    index++;
    revealed = false;
  }

  async function finish(expired = false) {
    if (!spec || disposed || finished) return;
    const final = clock?.read();
    if (final) elapsed = final.elapsed;
    timedOut = expired || !!final?.expired;
    commit();
    finished = true;
    // Long sources and on-screen keyboards can leave the result header above the viewport.
    window.scrollTo(0, 0);
    clearInterval(tick);
    if (spec.mistakeQuick) return;
    const n = spec.questions.length;
    const answered = scores.length;
    const perfect = correctCount === n;
    const xp = Math.round(points * 5) + (perfect ? 10 : 0);
    await record({ quizzes: 1, questions: answered, xp });
    await saveResult({
      kind: 'quiz', ref: spec.ref, score: correctCount, total: n, ms: elapsed,
      ...(spec.paper && spec.questionSet ? { meta: paperResultMeta(actualTiming, timedOut, spec.questionSet) } : {}),
    });
    // A lesson's check schedules its next review (course/progress.ts); unanswered questions count as wrong.
    if (spec.ref.startsWith('lesson:')) {
      const id = spec.ref.slice(7);
      const previous = await courseState().then((state) => state[id] ?? null).catch(() => undefined);
      lessonCompletion = { previous, current: await lessonFinished(id, points / n) };
    }
    if (correctCount / n >= 0.7) setTimeout(() => burst(), 250);
  }

  // «Почему?»: after a right answer about an event, one tap adds its causes as the next (extended) question.
  let whyAdded = $state(new Set<number>());
  let lessonCompletion = $state<LessonCheckCompletion | null>(null);
  const why = $derived.by(() => {
    if (spec?.paper || spec?.exam || spec?.mistakeQuick || !revealed || lastScore < 0.999 || !current) return null;
    const q = current as GeneratedQuestion;
    if (q.type === 'open' || !q.entity || kb.get(q.entity)?.kind !== 'event') return null;
    return whyQuestion(q.entity);
  });
  function addWhy() {
    if (!spec || !why || !refreshClock()) return;
    spec.questions.splice(index + 1, 0, why);
    whyAdded = new Set([...whyAdded, index]);
  }

  function periodOfEntity(id: string): string | undefined {
    const e = kb.get(id);
    if (!e) return undefined;
    const it = e.item as { period?: string; periods?: string[] };
    return it.period ?? it.periods?.[0];
  }

  const verdict = $derived(lastScore >= 0.999 ? 'ok' : lastScore > 0 ? 'part' : 'bad');
</script>

<div class="page immersive run">
  <header class="bar">
    <IconButton icon={X} label="Закрыть" onclick={close} />
    {#if spec && spec.questions.length > 0 && !finished}
      {#if spec.questions.length <= 24}
        <div class="dots grow" aria-label="Прогресс">
          {#each spec.questions as _, i (i)}
            <span class="d" class:cur={i === index} class:ok={(scores[i] ?? -1) >= 0.999} class:part={scores[i] !== undefined && scores[i]! > 0 && scores[i]! < 0.999} class:bad={scores[i] === 0}></span>
          {/each}
        </div>
      {:else}
        <span class="count grow num" aria-label="Прогресс">{index + 1}/{spec.questions.length}</span>
      {/if}
      {#if timeLimit}
        <span class="timer num" role="timer" aria-label="Осталось времени" class:low={timeLimit - elapsed < 30000}><Timer size={15} /> {countdown(timeLimit - elapsed)}</span>
      {:else if spec.questions.length <= 24}
        <span class="count num">{index + 1}/{spec.questions.length}</span>
      {/if}
    {:else}
      <span class="grow"></span>
    {/if}
  </header>

  {#if loading}
    <div class="center muted">Составляю вопросы…</div>
  {:else if !spec || spec.questions.length === 0}
    {#if router.query.has('stamp')}
      <EmptyState title="Вариант недоступен" text="Состав материалов изменился или задания недоступны. Выберите вариант снова.">
        <Button href="/quiz/probes">К пробникам</Button>
      </EmptyState>
    {:else if spec?.fromMistakes && spec.mistakePracticeAvailable}
      <EmptyState
        title={spec.mistakeQuick ? 'Нет ошибок по этому навыку' : 'По расписанию пока ничего нет'}
        text={spec.mistakeQuick ? 'Можно взять быстрый набор из всех ошибок.' : 'Ошибки вернутся в свой день. Можно потренироваться сейчас без опыта и изменения сроков.'}
      >
        <Button href="/quiz/run?src=mistakes&practice=1">Потренироваться сейчас</Button>
        <Button variant="secondary" href="/quiz">К тестам</Button>
      </EmptyState>
    {:else}
      <EmptyState title={spec?.fromMistakes ? 'Ошибок пока нет' : 'Вопросов не нашлось'} text={spec?.fromMistakes ? 'Здесь появятся вопросы из ваших тестов.' : 'Для этого теста не хватает материалов.'}>
        <Button href="/quiz">К тестам</Button>
      </EmptyState>
    {/if}
  {:else if finished}
    <div class="results" in:scale={{ start: 0.92, duration: 380 }}>
      {#if spec.ref.startsWith('lesson:')}
        <LessonCompletionSummary lessonId={spec.ref.slice(7)} title={spec.title} completion={lessonCompletion}
          {points} correct={correctCount} total={spec.questions.length} {elapsed}
          xp={Math.round(points * 5) + (correctCount === spec.questions.length ? 10 : 0)} />
      {:else}
        <span class="eyebrow">{spec.title}</span>
        {#if timedOut}<p class="timeout" role="status">Время вышло. Неотвеченные задания не засчитаны.</p>{/if}
        {#if spec.paper}
          <p class="muted small">{actualTiming ? (actualTiming.basis === 'organizer' ? 'С таймером организатора' : 'С расчётным таймером') : 'Без таймера'}</p>
        {/if}
        <ProgressRing value={points / spec.questions.length} size={150} stroke={12} color={correctCount / spec.questions.length >= 0.7 ? 'var(--success)' : 'var(--accent)'}>
          <div class="score"><strong class="num">{Math.round((points / spec.questions.length) * 100)}%</strong><span>от максимума</span></div>
        </ProgressRing>
        <h1>{correctCount === spec.questions.length ? 'Безупречно!' : correctCount / spec.questions.length >= 0.7 ? 'Отличный результат' : correctCount / spec.questions.length >= 0.4 ? 'Неплохо, есть над чем поработать' : 'Стоит повторить тему'}</h1>
        <Ornament />
        {#if spec.mistakeQuick}
          <p class="summary"><span>Без ошибок: {correctCount} из {spec.questions.length}</span><span class="muted">Без опыта и записи в историю. Сроки повторения не изменились.</span></p>
        {:else}
          <p class="summary"><span>Без ошибок: {correctCount} из {spec.questions.length}</span><span class="muted">Время: {formatDuration(elapsed)} · +{Math.round(points * 5) + (correctCount === spec.questions.length ? 10 : 0)} опыта</span></p>
        {/if}
      {/if}

      <QuizSkillLoss questions={spec.questions} {scores} />
      <QuizReview questions={spec.questions} {scores} {guesses} {given} />

      <div class="stack actions">
        {#if !spec.mistakeQuick && scores.some((s) => s < 0.999)}<Button full icon={RotateCcw} onclick={() => (location.hash = '#/quiz/run?src=mistakes', location.reload())}>Работа над ошибками</Button>{/if}
        <Button full variant="secondary" onclick={() => navigate('/quiz', { replace: true })}>К тестам</Button>
      </div>
    </div>
  {:else if current && QC}
    {#if spec.mistakeQuick}<p class="small muted">{spec.title} · без записи результата</p>{/if}
    {#key index}
      <article class="q" in:fly={{ x: 36, duration: 300 }}>
        <div class="row meta">
          <Badge tone="accent">{QUESTION_TYPE_LABELS[current.type]}</Badge>
          {#if current.points && current.points > 1}<Badge tone="gold">{pluralN(current.points, ['балл', 'балла', 'баллов'])}</Badge>{/if}
        </div>
        <h2 class="prompt">{current.prompt}</h2>
        {#if currentImage}<QuestionImage src={currentImage} />{/if}
        {#if current.excerpt}<blockquote>{current.excerpt}</blockquote>{/if}
        <QC q={current} {revealed} onsubmit={submit} />

        {#if revealed}
          <div class="feedback {verdict}" in:fly={{ y: 16, duration: 260 }}>
            <div class="row head">
              <span class="v grow">{#if guessed}Наугад — вопрос вернётся завтра{:else if verdict === 'ok'}<Check size={18} /> Верно{:else if verdict === 'part'}Частично верно · {Math.round(lastScore * 100)}%{:else}Неверно{/if}</span>
              {#if verdict === 'ok' && current.type !== 'open' && !spec.mistakeQuick}
                <button class="guess" onclick={guess} title="Угаданный ответ не засчитывается в карту знаний: вопрос вернётся завтра">Угадал</button>
              {/if}
            </div>
            {#if current.explain}<div class="rich exp">{@html richText(current.explain)}</div>{/if}
            {#if why && !whyAdded.has(index)}
              <button class="why" onclick={addWhy}>Почему это произошло? <small>добавить следующим развёрнутое задание о причинах</small></button>
            {/if}
            <Button full iconRight={ArrowRight} onclick={next}>{index + 1 >= spec.questions.length ? 'Результаты' : 'Далее'}</Button>
          </div>
        {/if}
      </article>
    {/key}
  {/if}
</div>

<style>
  .run { display: flex; flex-direction: column; min-height: 100dvh; }
  .bar { display: flex; align-items: center; gap: var(--sp-3); padding: calc(var(--safe-top) + var(--sp-3)) 0 var(--sp-3); position: sticky; top: 0; background: var(--bg); z-index: 5; }
  .dots { display: flex; gap: 4px; }
  .d { flex: 1; height: 6px; border-radius: 3px; background: var(--surface-3); transition: background-color var(--dur-3); }
  .d.cur { background: var(--ink-3); }
  .d.ok { background: var(--success); }
  .d.part { background: var(--warning); }
  .d.bad { background: var(--danger); }
  .count, .timer { font-weight: 700; color: var(--ink-3); display: inline-flex; align-items: center; gap: 4px; }
  .timer.low, .timeout { color: var(--danger); }
  .small, .timeout { font-size: var(--text-sm); margin: 0; }
  .center { flex: 1; display: grid; place-items: center; }
  .q { display: flex; flex-direction: column; gap: var(--sp-3); padding-top: var(--sp-2); }
  .meta { gap: var(--sp-2); }
  .prompt { font-size: var(--text-2xl); line-height: 1.2; }
  .why { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; width: 100%; margin: 0 0 var(--sp-3); padding: 10px 14px; border-radius: var(--r-md); border: 1.5px dashed var(--accent); background: none; color: var(--accent); font-weight: 650; text-align: left; cursor: pointer; }
  .guess { padding: 4px 12px; border-radius: var(--r-full); border: 1px solid var(--line-strong); background: none; color: var(--ink-2); font-size: var(--text-xs); font-weight: 650; cursor: pointer; }
  .why small { font-weight: 400; color: var(--ink-3); font-size: var(--text-xs); }
  blockquote { white-space: pre-line; margin: 0; padding: var(--sp-4); border-left: 3px solid var(--gold); background: var(--gold-soft); border-radius: 0 var(--r-md) var(--r-md) 0; font-family: var(--font-read); font-size: var(--text-md); line-height: 1.55; }
  .feedback { display: flex; flex-direction: column; gap: var(--sp-3); padding: var(--sp-4); border-radius: var(--r-lg); border: 1px solid var(--line); background: var(--surface); box-shadow: var(--shadow-2); margin-top: var(--sp-2); }
  .feedback .v { display: inline-flex; align-items: center; gap: 6px; font-weight: 700; }
  .feedback.ok .v { color: var(--success); }
  .feedback.part .v { color: var(--warning); }
  .feedback.bad .v { color: var(--danger); }
  .exp { font-size: var(--text-sm); color: var(--ink-2); line-height: 1.5; }
  .results { display: flex; flex-direction: column; align-items: center; gap: var(--sp-3); text-align: center; padding-top: var(--sp-4); }
  .results h1 { font-size: var(--text-2xl); }
  .score { display: flex; flex-direction: column; }
  .score strong { font-family: var(--font-display); font-size: var(--text-3xl); }
  .score span { font-size: var(--text-xs); color: var(--ink-3); }
  .summary { display: grid; gap: var(--sp-1); font-size: var(--text-sm); }
  .actions { width: 100%; margin-top: var(--sp-4); }
</style>
