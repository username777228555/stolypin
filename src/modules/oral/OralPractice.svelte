<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { ArrowRight, RotateCcw } from '@lucide/svelte';
  import Button from '$lib/design/components/Button.svelte';
  import { confirmDialog } from '$lib/core/ui.svelte';
  import { countdown, startQuizClock } from '$lib/modules/quiz/paper-timing';
  import { readOralTiming } from './timing';
  import { ORAL_FORMAT, RUBRIC, type Criterion, type OralTopic } from './topics';
  import {
    emptyOralDraft, hasOralDraft, loadOralDraft, MAX_NOTES, parseMark, saveOralDraft, selfPoints,
    type OralField, type OralStep,
  } from './draft';

  let { topic, timed = false }: { topic: OralTopic; timed?: boolean } = $props();
  // The route remounts on topic or mode changes. The other mode's notes stay untouched.
  const key = untrack(() => ({ id: topic.id, revision: topic.revision, timed }));
  let draft = $state(untrack(() => loadOralDraft(key)));
  let now = $state(Date.now());
  let readNow = Date.now;
  let saveUnavailable = $state(false);
  let heading: HTMLHeadingElement | undefined = $state();
  const names = ['Подготовьте тезисы', 'Выступите вслух', 'Ответьте на два вопроса', 'Задайте свой вопрос', 'Самопроверка'] as const;
  const actions = ['К выступлению', 'К вопросам', 'К своему вопросу', 'К самопроверке'] as const;
  const points = $derived(selfPoints(draft.marks));
  const read = $derived(readOralTiming(draft.timing, now));
  const preparationStarted = $derived(!timed || draft.timing !== undefined);
  const speechStarted = $derived(!timed || draft.timing?.roundAt !== undefined);
  const preparationClosed = $derived(timed && read.preparation === 0);
  const answersClosed = $derived(timed && read.round === 0);

  function syncTime() {
    now = Math.max(now, readNow());
  }

  onMount(() => {
    if (!timed) return;
    const origin = Date.now();
    const clock = startQuizClock(0);
    // The existing stopwatch already chooses wall time and monotonic time defensively.
    // Saved phase starts are absolute timestamps, so re-opening is not a pause.
    readNow = () => origin + clock.read().elapsed;
    syncTime();
    const ticker = window.setInterval(() => {
      if (draft.timing && draft.step < 3) syncTime();
    }, 250);
    document.addEventListener('visibilitychange', syncTime);
    window.addEventListener('focus', syncTime);
    window.addEventListener('pageshow', syncTime);
    return () => {
      window.clearInterval(ticker);
      document.removeEventListener('visibilitychange', syncTime);
      window.removeEventListener('focus', syncTime);
      window.removeEventListener('pageshow', syncTime);
    };
  });

  function save() {
    saveUnavailable = !saveOralDraft(key, draft);
  }

  function write(field: OralField, value: string): boolean {
    if (timed) {
      syncTime();
      const limits = readOralTiming(draft.timing, now);
      if (field === 'notes' && (!draft.timing || limits.preparation === 0)) return false;
      if ((field === 'jury' || field === 'participant') && (draft.timing?.roundAt === undefined || limits.round === 0)) return false;
    }
    draft.fields[field] = value.slice(0, MAX_NOTES);
    save();
    return true;
  }

  async function startPreparation() {
    if (!timed || draft.timing) return;
    syncTime();
    draft.timing = { preparationAt: now };
    save();
    await focusStep();
  }

  function startSpeech() {
    if (!timed || !draft.timing || draft.timing.roundAt !== undefined || draft.step !== 1) return;
    syncTime();
    draft.timing.roundAt = now;
    save();
  }

  function mark(id: Criterion, max: number, input: HTMLInputElement) {
    const value = parseMark(input.value, max);
    if (value === undefined) delete draft.marks[id];
    else draft.marks[id] = value;
    input.value = value === undefined ? '' : String(value);
    save();
  }

  async function focusStep() {
    await tick();
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: 'start' });
  }

  async function go(step: OralStep) {
    if (timed) {
      syncTime();
      if (step <= draft.step || !draft.timing || (draft.step === 1 && draft.timing.roundAt === undefined)) return;
    }
    draft.step = step;
    save();
    await focusStep();
  }

  async function clear() {
    if (!hasOralDraft(draft)) return;
    if (!await confirmDialog('Сбросить репетицию?', {
      message: 'Тезисы, ответы и самооценка по этой теме будут удалены с этого устройства.',
      ok: 'Сбросить',
      danger: true,
    })) return;
    draft = emptyOralDraft();
    save();
    await focusStep();
  }
</script>

{#snippet field(key: OralField, label: string, placeholder: string, rows = 3, locked = false)}
  <div class="field">
    <label for={'oral-' + key}>{label}</label>
    <textarea
      id={'oral-' + key}
      {rows}
      {placeholder}
      value={draft.fields[key]}
      maxlength={MAX_NOTES}
      readonly={locked}
      oninput={(event) => {
        if (!write(key, event.currentTarget.value)) event.currentTarget.value = draft.fields[key];
      }}
    ></textarea>
  </div>
{/snippet}

{#snippet rule(i: number)}
  {@const criterion = RUBRIC[i]!}
  <label class="rating">
    <span><strong>{criterion.label}</strong><small>{criterion.detail}</small></span>
    <span class="rating-value">
      <input
        type="number" inputmode="numeric" min="0" max={criterion.max} step="1"
        aria-label={criterion.label + ': ваша отметка'}
        value={draft.marks[criterion.id] ?? ''}
        oninput={(event) => mark(criterion.id, criterion.max, event.currentTarget)}
      />
      <small aria-hidden="true">из {criterion.max}</small>
    </span>
  </label>
{/snippet}

{#if !preparationStarted}
  <section class="topic panel" aria-labelledby="oral-clock-start">
    <p class="eyebrow">По времени · финал {ORAL_FORMAT.season}</p>
    <h2 id="oral-clock-start">{topic.title}</h2>
    <p>Откройте источник и начните подготовку. На неё {ORAL_FORMAT.preparationMinutes} минут. Отдельно запустите доклад: до {ORAL_FORMAT.speechMinutes} минут на речь и до {ORAL_FORMAT.speechAndAnswersMinutes} минут на речь вместе с ответами.</p>
    <p>Отсчёт не остановится при выходе. Это отдельная репетиция: записи звука и автоматической оценки нет.</p>
    <Button full iconRight={ArrowRight} onclick={startPreparation}>Начать подготовку</Button>
  </section>
{:else}
<article class="topic panel" aria-labelledby="oral-topic">
  <p class="eyebrow">{topic.era}</p>
  <h2 id="oral-topic">{topic.title}</h2>
  <p>{topic.prompt}</p>
  {#key draft.step === 0}
    <details open={draft.step === 0}>
      <summary>Источник</summary>
      <h3>{topic.source.title}</h3>
      <p class="muted small">{topic.source.date}</p>
      <blockquote>{topic.source.excerpt}</blockquote>
      <p class="small">{topic.source.notes}</p>
      <p class="source-links">
        <a href={topic.source.url} target="_blank" rel="noopener noreferrer">{topic.source.edition}</a>
        <a href={topic.source.researchUrl} target="_blank" rel="noopener noreferrer">{topic.source.research}</a>
      </p>
    </details>
  {/key}
</article>

<section class="panel stage" aria-labelledby="oral-stage">
  <div class="meter" aria-hidden="true">
    {#each names as label, i (label)}
      <span class:covered={i <= draft.step}></span>
    {/each}
  </div>
  <p class="eyebrow step-label">Репетиция · шаг {draft.step + 1} из 5</p>
  <h2 id="oral-stage" bind:this={heading} tabindex="-1">{names[draft.step]}</h2>

  {#if timed && draft.step === 0 && read.preparation !== undefined}
    <div class="clocks">
      <div role="timer" aria-label="Время подготовки"><span>Подготовка</span><strong class="num">{countdown(read.preparation)}</strong></div>
    </div>
    {#if preparationClosed}<p class="helper" role="status">Время подготовки вышло. Тезисы сохранены и доступны для чтения.</p>{/if}
  {:else if timed && (draft.step === 1 || draft.step === 2) && read.round !== undefined}
    <div class="clocks">
      {#if draft.step === 1 && read.speech !== undefined}
        <div role="timer" aria-label="Время доклада"><span>Доклад</span><strong class="num">{countdown(read.speech)}</strong></div>
      {/if}
      <div role="timer" aria-label="Общее время доклада и ответов"><span>Доклад и ответы</span><strong class="num">{countdown(read.round)}</strong></div>
    </div>
    {#if answersClosed}<p class="helper" role="status">Общее время доклада и ответов вышло. Записи доступны для чтения.</p>
    {:else if draft.step === 1 && read.speech === 0}<p class="helper" role="status">Время доклада вышло. Перейдите к вопросам, пока есть общее время.</p>{/if}
  {/if}

  {#if draft.step === 0}
    <p class="helper">{preparationClosed ? 'Перейдите к выступлению. Следующий отсчёт начнётся по кнопке «Начать доклад».' : 'Наметьте ход доклада: эпоха, проблема, детали источника и вывод. Не переписывайте весь отрывок.'}</p>
    {@render field('notes', 'Ваши тезисы', 'Какой вопрос ставит источник? Какие детали помогут ответить?', 4, preparationClosed)}
  {:else if draft.step === 1}
    {#if timed}
      {#if read.speech !== 0}
        <p class="helper">{speechStarted ? 'Расскажите о проблеме и объясните вывод вслух. На доклад и ответы действует общий отсчёт.' : 'Отсчёт начнётся по кнопке «Начать доклад». Звук не записывается.'}</p>
      {/if}
      {#if !speechStarted}<Button full variant="soft" onclick={startSpeech}>Начать доклад</Button>{/if}
    {:else}
      <p class="helper">Расскажите о проблеме и объясните свой вывод вслух. Попробуйте не читать тезисы дословно. Записи звука и таймера нет.</p>
    {/if}
    {#if draft.fields.notes.trim()}
      <details open>
        <summary>Ваши тезисы</summary>
        <p class="user-text">{draft.fields.notes}</p>
      </details>
    {/if}
  {:else if draft.step === 2}
    <p class="helper">{answersClosed ? 'Дальше задайте свой вопрос. Разбор этих ответов откроется в самопроверке.' : timed ? 'Ответьте вслух и при желании запишите главное. Возможные ответы можно открыть после обсуждения.' : 'Ответьте вслух, затем при желании запишите главное или сравните со способом рассуждения.'}</p>
    {#each topic.discussion as item, i (item.question)}
      <article class="discussion">
        <p class="eyebrow">{i === 0 ? 'Вопрос жюри' : 'Вопрос другого участника'}</p>
        <h3>{item.question}</h3>
        {@render field(i === 0 ? 'jury' : 'participant', i === 0 ? 'Заметка к первому ответу' : 'Заметка ко второму ответу', 'На какую деталь вы опираетесь?', 3, answersClosed)}
        {#if !timed}
          <details>
            <summary>{i === 0 ? 'Возможный ход первого ответа' : 'Возможный ход второго ответа'}</summary>
            <p>{item.hint}</p>
          </details>
        {/if}
      </article>
    {/each}
  {:else if draft.step === 3}
    <p class="helper">Представьте, что другой участник сказал это в своём докладе. Задайте вопрос, который поможет уточнить вывод, а не поставить человека в тупик.</p>
    <blockquote>{topic.peer.claim}</blockquote>
    {@render field('ownQuestion', 'Ваш вопрос к докладчику', 'Что в таком выводе нужно уточнить по источнику?')}
    <details>
      <summary>Пример уточняющего вопроса</summary>
      <p>{topic.peer.possibleQuestion}</p>
    </details>
  {:else}
    <p class="helper">Сначала оцените выступление и обсуждение сами или с наставником. Это личная отметка, а не оценка приложения или жюри.</p>
    {#if timed}
      <details>
        <summary>Разобрать два ответа</summary>
        {#each topic.discussion as item (item.question)}
          <h3>{item.question}</h3>
          <p>{item.hint}</p>
        {/each}
      </details>
    {/if}
    <details>
      <summary>Сверить построение доклада</summary>
      <ol class="outline">
        {#each topic.outline as item (item)}<li>{item}</li>{/each}
      </ol>
    </details>
    <details>
      <summary>Критерии и баллы · финал {ORAL_FORMAT.season}</summary>
      <p class="helper">Заполняйте только те строки, которые можете оценить. Смысл ответа приложение не проверяет.</p>
      <output class="score" aria-live="polite">
        {#if points.entered}
          Самооценка: {points.total} из {ORAL_FORMAT.maxPoints} · заполнено {points.entered} из {RUBRIC.length}
        {:else}
          Пока без отметок
        {/if}
      </output>
      <h3>Доклад · до 35 баллов</h3>
      {#each RUBRIC.slice(0, 8) as criterion, i (criterion.id)}{@render rule(i)}{/each}
      <h3>Обсуждение · до 15 баллов</h3>
      {#each RUBRIC.slice(8) as criterion, i (criterion.id)}{@render rule(i + 8)}{/each}
      <a href={ORAL_FORMAT.url} target="_blank" rel="noopener noreferrer">Официальный лист третьего тура {ORAL_FORMAT.season}</a>
    </details>
  {/if}

  <div class="actions">
    {#if draft.step !== 4}
      <Button full iconRight={ArrowRight} disabled={timed && draft.step === 1 && !speechStarted} onclick={() => go((draft.step + 1) as OralStep)}>{actions[draft.step]}</Button>
    {:else}
      <Button full variant="secondary" href="/practice/oral">К темам</Button>
    {/if}
    {#if draft.step > 0 && !timed}
      <Button full variant="ghost" onclick={() => go((draft.step - 1) as OralStep)}>Предыдущий шаг</Button>
    {/if}
  </div>
</section>
{/if}
{#if saveUnavailable}
  <p class="status" role="status">Не удалось сохранить репетицию. Записи доступны, пока эта страница открыта.</p>
{:else if hasOralDraft(draft)}
  <p class="status">Репетиция сохранена на этом устройстве.</p>
{/if}
{#if hasOralDraft(draft)}
  <Button size="sm" variant="ghost" icon={RotateCcw} onclick={clear}>Сбросить репетицию</Button>
{/if}

<style>
  .panel { margin-top: var(--sp-4); padding: clamp(12px, 4vw, 20px); min-width: 0; background: var(--surface); border-radius: var(--r-xl); border: 1px solid var(--line); }
  .topic { border-top: 3px solid var(--accent); }
  .eyebrow { margin: 0 0 5px; }
  .topic > .eyebrow { color: var(--accent); }
  h2 { margin: 3px 0 7px; font-family: var(--font-read); font-size: var(--text-xl); line-height: 1.22; }
  h3 { margin: 7px 0 5px; font-size: var(--text-sm); color: var(--ink); }
  p { margin: 4px 0 8px; color: var(--ink-2); font-size: var(--text-sm); }
  p.small { font-size: var(--text-xs); }
  .stage > h2 { scroll-margin-top: calc(var(--safe-top) + var(--header-h) + var(--winter-top-pad, 0px) + 32px); }
  .stage > h2:focus { outline: none; }
  blockquote { margin: 9px 0; padding: 9px 10px; background: var(--accent-soft); border-left: 2px solid var(--accent); border-radius: 0 var(--r-md) var(--r-md) 0; color: var(--ink); font-family: var(--font-read); font-size: var(--text-md); }
  details { margin: 7px 0; padding: 8px 9px; border: 1px solid var(--line); border-radius: var(--r-md); font-size: var(--text-sm); }
  summary { cursor: pointer; font-weight: 650; color: var(--ink); }
  a { color: var(--accent); text-decoration: underline; text-underline-offset: .17em; }
  .source-links { display: grid; gap: 5px; font-size: var(--text-xs); margin-bottom: 0; }
  .meter { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 4px; margin-bottom: 8px; }
  .meter span { height: 3px; border-radius: var(--r-full); background: var(--line); }
  .meter span.covered { background: var(--accent); }
  .step-label { color: var(--ink-2); }
  .field { display: grid; gap: 4px; margin: 10px 0; }
  .field label { color: var(--ink); font-size: var(--text-sm); font-weight: 650; }
  textarea {
    resize: vertical; width: 100%; min-width: 0; min-height: 72px; max-height: 50vh; padding: 9px;
    background: var(--surface-2); color: var(--ink); border: 1px solid var(--line-strong); border-radius: var(--r-md);
    font: inherit; font-size: max(16px, var(--text-sm)); line-height: 1.4;
  }
  textarea:focus-visible, .rating input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  textarea::placeholder { color: var(--ink-3); }
  .user-text { white-space: pre-wrap; }
  .discussion { margin-top: 10px; padding: 10px; border-radius: var(--r-lg); background: var(--surface-2); }
  .discussion .eyebrow { color: var(--accent); }
  .discussion details, .discussion textarea { background: var(--surface); }
  .outline { padding-left: 18px; margin: 8px 0; }
  .outline li { margin: 6px 0; }
  .score { display: block; min-height: 30px; margin: 7px 0 9px; padding: 6px; border-radius: var(--r-sm); background: var(--accent-soft); color: var(--ink); }
  .rating { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 6px; border-top: 1px solid var(--line); padding: 6px 0; }
  .rating small { display: block; color: var(--ink-2); margin: 3px 0; font-size: var(--text-xs); }
  .rating-value input { width: 48px; min-height: 42px; padding: 5px; border: 1px solid var(--line-strong); border-radius: var(--r-sm); background: var(--surface-2); color: var(--ink); font: inherit; font-size: max(16px, var(--text-sm)); }
  .rating-value small { text-align: center; }
  .actions { display: grid; gap: 4px; margin-top: 12px; }
  .status { margin: 9px 0 3px; font-size: var(--text-xs); }
  .clocks { display: grid; gap: 6px; margin: 7px 0 10px; }
  .clocks > div {
    display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 2px 8px; padding: 6px 8px;
    background: var(--accent-soft); color: var(--ink); border-radius: var(--r-md); font-size: var(--text-xs);
  }
  .clocks strong { font-size: var(--text-sm); font-variant-numeric: tabular-nums; }
</style>
