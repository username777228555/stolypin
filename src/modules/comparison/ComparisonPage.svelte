<script lang="ts">
  import { ChevronRight, GitCompareArrows } from '@lucide/svelte';
  import { router } from '$lib/core/router.svelte';
  import PageHeader from '$lib/design/components/PageHeader.svelte';
  import Button from '$lib/design/components/Button.svelte';
  import EmptyState from '$lib/design/components/EmptyState.svelte';
  import ComparisonCaseForm from './ComparisonCaseForm.svelte';
  import { COMPARISON_CASES, EXAM_REFERENCE, findComparison } from './cases';
  import { filledFields, loadComparison } from './draft';

  const id = $derived(router.params.id);
  const task = $derived(findComparison(id));
</script>

<div class="page comparison-page">
  <PageHeader title="Сравнение" eyebrow="Практика · ЕГЭ 2027" back={id ? '/practice/compare' : '/practice'} large={!id} />
  {#if task}
    <ComparisonCaseForm {task} />
  {:else if id}
    <EmptyState title="Задание не найдено" text="Выберите одну из двух тем тренажёра.">
      <Button href="/practice/compare">К темам</Button>
    </EmptyState>
  {:else}
    <section class="intro surface" aria-labelledby="compare-intro">
      <div class="intro-art" aria-hidden="true"><span>А</span><GitCompareArrows size={20} /><span>Б</span></div>
      <p class="eyebrow">ЕГЭ · № 21</p>
      <h2 id="compare-intro">Один тезис, две пары фактов</h2>
      <p>Выберите тему. В черновике сопоставьте два явления по одному признаку, затем сверьте ответ с примером.</p>
    </section>

    <section class="topics" aria-labelledby="compare-topics">
      <h2 id="compare-topics">Выберите тему</h2>
      {#each COMPARISON_CASES as item, i (item.id)}
        {@const resumed = filledFields(loadComparison(item).answers) > 0}
        <a class="topic surface" href={'#/practice/compare/' + item.id}>
          <span class="topic-index num" aria-hidden="true">{i + 1}</span>
          <span class="topic-content">
            <small class="eyebrow">{item.kind}{resumed ? ' · есть черновик' : ''}</small>
            <strong>{item.title}</strong>
            <span>{item.axes[0]} <span class="sep" aria-hidden="true">/</span> {item.axes[1]}</span>
          </span>
          <ChevronRight class="topic-arrow" size={18} aria-hidden="true" />
        </a>
      {/each}
    </section>

    <details class="format">
      <summary>Как устроен формат ЕГЭ</summary>
      <p>В задании № 21 (2027) нужен один сравнительный тезис и два обоснования с историческими фактами. В тренажёре пометки «А» и «Б» помогают собрать черновик: в бланке обоснования пишут связными фразами.</p>
      <p>Здесь авторские примеры и самопроверка. Приложение не оценивает ответ за эксперта.</p>
      <a href={EXAM_REFERENCE.url} target="_blank" rel="noopener noreferrer">{EXAM_REFERENCE.title}: {EXAM_REFERENCE.locator}</a>
    </details>
  {/if}
</div>

<style>
  .comparison-page { max-width: min(100%, 720px); overflow-wrap: anywhere; }
  .intro, .topics, .format { margin-top: var(--sp-4); }
  .intro { padding: clamp(14px, 4vw, 23px); border-radius: var(--r-xl); border: 1px solid var(--line); background: color-mix(in srgb, var(--surface) 92%, var(--accent)); }
  .intro-art { display: flex; align-items: center; gap: 7px; color: var(--accent); margin-bottom: var(--sp-3); }
  .intro-art span { display: grid; place-items: center; inline-size: 32px; block-size: 32px; border: 1px solid var(--line-strong); border-radius: var(--r-sm); background: var(--surface); font-family: var(--font-read); font-weight: 720; line-height: 1; }
  .intro .eyebrow, .topic-content .eyebrow { color: var(--accent); margin: 0; }
  .intro h2 { margin: 5px 0 7px; font-family: var(--font-read); font-size: var(--text-2xl); line-height: 1.16; }
  .intro p:last-child { margin: 0; color: var(--ink-2); font-size: var(--text-sm); max-width: 46ch; }
  .topics { display: grid; gap: 8px; }
  .topics h2 { margin: 0 0 2px; font-size: var(--text-lg); }
  .topic { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 10px; text-decoration: none; padding: 11px 12px; color: var(--ink); border: 1px solid var(--line); border-radius: var(--r-lg); background: var(--surface); }
  .topic:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .topic-index { display: grid; place-items: center; background: var(--accent-soft); color: var(--accent); border-radius: var(--r-full); width: 30px; height: 30px; font-weight: 700; }
  .topic-content { display: grid; gap: 3px; min-width: 0; }
  .topic-content > strong { line-height: 1.22; }
  .topic-content > span { font-size: var(--text-xs); color: var(--ink-2); }
  .sep, .topic :global(.topic-arrow) { color: var(--ink-3); }
  .format { padding: 12px; border: 1px solid var(--line); border-radius: var(--r-lg); background: var(--surface); color: var(--ink-2); font-size: var(--text-sm); }
  .format summary { cursor: pointer; font-weight: 650; color: var(--ink); }
  .format p { margin: 8px 0; }
  .format a { color: var(--accent); text-decoration: underline; text-underline-offset: .17em; }
</style>
