<script lang="ts">
  import { tick } from 'svelte';
  import { ChevronLeft, ChevronRight } from '@lucide/svelte';
  import Button from '$lib/design/components/Button.svelte';
  import type { OralQuestionBank } from './question-bank';
  import type { OralTopic } from './topics';

  let { bank, topic }: { bank: OralQuestionBank; topic: OralTopic } = $props();
  let selected = $state(0);
  let questionHeading: HTMLHeadingElement | undefined = $state();
  const question = $derived(bank.questions[selected]!);

  async function moveQuestion(step: -1 | 1) {
    const next = selected + step;
    if (next < 0 || next >= bank.questions.length) return;
    selected = next;
    await tick();
    questionHeading?.focus({ preventScroll: true });
    questionHeading?.scrollIntoView({ block: 'nearest' });
  }
</script>

<section class="bank" aria-labelledby="bank-topic">
  <div class="bank-head">
    <p class="eyebrow">{topic.era} · без таймера</p>
    <h2 id="bank-topic">{topic.title}</h2>
    <p>Ответьте вслух: тезис, деталь источника и предел вывода. Без баллов и записи.</p>
  </div>
  <label class="picker">
    <span>Выберите вопрос</span>
    <select bind:value={selected}>
      {#each bank.questions as item, i (item.id)}
        <option value={i}>{i + 1}. {item.skill}</option>
      {/each}
    </select>
  </label>

  {#key question.id}
    <article class="question-card" aria-labelledby="bank-question">
      <p class="eyebrow">Вопрос {selected + 1} из {bank.questions.length}</p>
      <h3 id="bank-question" bind:this={questionHeading} tabindex="-1">{question.question}</h3>
      <div class="clue">
        <strong>Деталь источника</strong>
        <p>{question.clue}</p>
      </div>
      <details class="answer">
        <summary>Показать ход ответа</summary>
        <dl>
          <div><dt>Тезис</dt><dd>{question.thesis}</dd></div>
          <div><dt>Доказательство</dt><dd>{question.evidence}</dd></div>
          <div><dt>Предел вывода</dt><dd>{question.limit}</dd></div>
        </dl>
      </details>
    </article>
  {/key}

  <div class="question-nav">
    <button type="button" onclick={() => moveQuestion(-1)} disabled={selected === 0}>
      <ChevronLeft size={16} aria-hidden="true" /> Предыдущий
    </button>
    <button type="button" onclick={() => moveQuestion(1)} disabled={selected === bank.questions.length - 1}>
      Следующий <ChevronRight size={16} aria-hidden="true" />
    </button>
  </div>
  <a class="source" href={bank.sourceUrl} target="_blank" rel="noopener noreferrer">{bank.sourceLabel}</a>
  <Button full variant="secondary" href={'/practice/oral/' + topic.id}>К репетиции</Button>
</section>

<style>
  .bank { display: grid; min-width: 0; gap: var(--sp-3); padding: clamp(12px, 4vw, 20px); margin-top: var(--sp-4); background: var(--surface); border: 1px solid var(--line); border-top: 3px solid var(--accent); border-radius: var(--r-xl); }
  .bank h2 { margin: 3px 0 7px; color: var(--ink); font-family: var(--font-read); font-size: var(--text-xl); line-height: 1.24; }
  .bank p, .answer dd { margin: 0; color: var(--ink-2); font-size: var(--text-sm); line-height: 1.43; }
  .bank .eyebrow { color: var(--accent); font-size: var(--text-xs); font-weight: 720; }
  .picker { display: grid; gap: 5px; min-width: 0; color: var(--ink); font-size: var(--text-sm); font-weight: 680; }
  select { min-width: 0; width: 100%; min-height: 44px; padding: 6px 9px; color: var(--ink); background: var(--surface-2); border: 1px solid var(--line-strong); border-radius: var(--r-md); font: inherit; font-size: max(16px, var(--text-sm)); }
  .question-card { padding: clamp(10px, 3vw, 15px); min-width: 0; border: 1px solid var(--line); background: var(--surface-2); border-radius: var(--r-lg); }
  .question-card h3 { margin: 4px 0 12px; color: var(--ink); font-size: var(--text-md); line-height: 1.36; scroll-margin-top: calc(var(--safe-top) + var(--header-h) + var(--winter-top-pad, 0px) + 32px); }
  .clue { display: grid; gap: 4px; padding-left: 9px; border-left: 3px solid var(--accent); }
  .clue strong, .answer dt { color: var(--ink); font-size: var(--text-sm); font-weight: 700; }
  .answer { margin-top: 11px; background: var(--surface); border: 1px solid var(--line); border-radius: var(--r-md); }
  summary { min-height: 44px; padding: 9px; cursor: pointer; color: var(--ink); font-size: var(--text-sm); font-weight: 700; }
  .answer dl { display: grid; gap: 6px; margin: 0; padding: 0 9px 9px; }
  .answer dl > div + div { border-top: 1px solid var(--line); padding-top: 5px; }
  .question-nav { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
  .question-nav button { display: flex; justify-content: center; align-items: center; gap: 4px; min-width: 0; min-height: 44px; padding: 5px; color: var(--ink); background: var(--surface-2); border: 1px solid var(--line); border-radius: var(--r-md); font: inherit; font-size: var(--text-sm); font-weight: 650; cursor: pointer; }
  .question-nav button:disabled { opacity: .46; cursor: default; }
  .question-nav :global(svg) { flex-shrink: 0; }
  .source { color: var(--accent); font-size: var(--text-xs); text-decoration: underline; text-underline-offset: .17em; }
  :is(select, summary, .source, .question-nav button, h3):focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
</style>
