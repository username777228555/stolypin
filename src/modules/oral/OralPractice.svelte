<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { ArrowRight, RotateCcw } from '@lucide/svelte';
  import Button from '$lib/design/components/Button.svelte';
  import { confirmDialog } from '$lib/core/ui.svelte';
  import { ORAL_FORMAT, RUBRIC, type Criterion, type OralTopic } from './topics';
  import {
    emptyOralDraft, hasOralDraft, loadOralDraft, MAX_NOTES, parseMark, saveOralDraft, selfPoints,
    type OralField, type OralStep,
  } from './draft';

  let { topic }: { topic: OralTopic } = $props();
  let draft = $state(untrack(() => loadOralDraft(topic)));
  let saveUnavailable = $state(false);
  let heading: HTMLHeadingElement | undefined = $state();
  const names = ['Подготовьте тезисы', 'Выступите вслух', 'Ответьте на два вопроса', 'Задайте свой вопрос', 'Самопроверка'] as const;
  const actions = ['К выступлению', 'К вопросам', 'К своему вопросу', 'К самопроверке'] as const;
  const points = $derived(selfPoints(draft.marks));

  function save() {
    saveUnavailable = !saveOralDraft(topic, draft);
  }

  function write(field: OralField, value: string) {
    draft.fields[field] = value.slice(0, MAX_NOTES);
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

{#snippet field(key: OralField, label: string, placeholder: string, rows = 3)}
  <div class="field">
    <label for={'oral-' + key}>{label}</label>
    <textarea
      id={'oral-' + key}
      {rows}
      {placeholder}
      value={draft.fields[key]}
      maxlength={MAX_NOTES}
      oninput={(event) => write(key, event.currentTarget.value)}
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

  {#if draft.step === 0}
    <p class="helper">Наметьте ход доклада: эпоха, проблема, детали источника и вывод. Не переписывайте весь отрывок.</p>
    {@render field('notes', 'Ваши тезисы', 'Какой вопрос ставит источник? Какие детали помогут ответить?', 4)}
  {:else if draft.step === 1}
    <p class="helper">Расскажите о проблеме и объясните свой вывод вслух. Попробуйте не читать тезисы дословно. Записи звука и таймера нет.</p>
    {#if draft.fields.notes.trim()}
      <details open>
        <summary>Ваши тезисы</summary>
        <p class="user-text">{draft.fields.notes}</p>
      </details>
    {/if}
  {:else if draft.step === 2}
    <p class="helper">Ответьте вслух, затем при желании запишите главное или сравните со способом рассуждения.</p>
    {#each topic.discussion as item, i (item.question)}
      <article class="discussion">
        <p class="eyebrow">{i === 0 ? 'Вопрос жюри' : 'Вопрос другого участника'}</p>
        <h3>{item.question}</h3>
        {@render field(i === 0 ? 'jury' : 'participant', i === 0 ? 'Заметка к первому ответу' : 'Заметка ко второму ответу', 'На какую деталь вы опираетесь?')}
        <details>
          <summary>{i === 0 ? 'Возможный ход первого ответа' : 'Возможный ход второго ответа'}</summary>
          <p>{item.hint}</p>
        </details>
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
      <Button full iconRight={ArrowRight} onclick={() => go((draft.step + 1) as OralStep)}>{actions[draft.step]}</Button>
    {:else}
      <Button full variant="secondary" href="/practice/oral">К темам</Button>
    {/if}
    {#if draft.step > 0}
      <Button full variant="ghost" onclick={() => go((draft.step - 1) as OralStep)}>Предыдущий шаг</Button>
    {/if}
  </div>
</section>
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
</style>
