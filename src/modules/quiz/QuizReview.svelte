<script lang="ts">
  /** A non-scoring debrief. Keep question numbers stable when switching from missed items to the full paper. */
  import { ChevronDown, CircleCheck, CircleDashed, CircleHelp, CircleX, CircleDot } from '@lucide/svelte';
  import { QUESTION_TYPE_LABELS, type Question } from '$lib/core/content/schema';
  import { kb } from '$lib/core/content/kb.svelte';
  import { richText } from '$lib/core/utils/text';
  import QuestionImage from '$lib/components/questions/QuestionImage.svelte';
  import Segmented from '$lib/design/components/Segmented.svelte';
  import { answerKey, reviewState } from './review';

  interface Props {
    questions: Question[];
    scores: number[];
    guesses: boolean[];
    given: (string | undefined)[];
  }

  let { questions, scores, guesses, given }: Props = $props();
  let view = $state<'missed' | 'all'>('missed');
  let open = $state<number | null>(null);
  const rows = $derived(questions.map((q, i) => ({ q, i, state: reviewState(scores[i], guesses[i]) })));
  const missed = $derived(rows.filter((r) => r.state !== 'correct'));
  const visible = $derived(view === 'missed' && missed.length ? missed : rows);
  const status = {
    correct: { icon: CircleCheck, label: 'Верно' },
    guessed: { icon: CircleHelp, label: 'Наугад' },
    partial: { icon: CircleDot, label: 'Частично' },
    wrong: { icon: CircleX, label: 'Неверно' },
    skipped: { icon: CircleDashed, label: 'Без ответа' },
  };
</script>

<section class="review stack" aria-label="Разбор ответов">
  {#if missed.length && missed.length !== rows.length}
    <Segmented
      bind:value={view}
      options={[
        { value: 'missed', label: 'К разбору', count: missed.length },
        { value: 'all', label: 'Все', count: rows.length },
      ]}
      onchange={() => (open = null)}
    />
  {:else}
    <h2>Разбор ответов</h2>
  {/if}

  {#each visible as { q, i, state } (i)}
    {@const Icon = status[state].icon}
    <div class="surface item" class:expanded={open === i}>
      <button type="button" class="row summary" aria-expanded={open === i} onclick={() => (open = open === i ? null : i)}>
        <span class="grow">
          <span class="row meta">
            <span class="kind">№ {i + 1} · {QUESTION_TYPE_LABELS[q.type]}</span>
            <span class="state {state}"><Icon size={14} />{status[state].label}</span>
          </span>
          <span>{q.prompt}</span>
          {#if q.excerpt && open !== i}<span class="context clamp-2">{q.excerpt}</span>{/if}
        </span>
        <span class="chevron"><ChevronDown size={17} /></span>
      </button>
      {#if open === i}
        {@const image = kb.questionImage(q)}
        {@const key = answerKey(q)}
        <div class="details stack">
          {#if image}<QuestionImage src={image} alt="Иллюстрация к заданию № {i + 1}" />{/if}
          {#if q.excerpt}<blockquote>{q.excerpt}</blockquote>{/if}
          {#if q.type === 'hints'}
            <ol>{#each q.hints as hint, j (j)}<li>{hint}</li>{/each}</ol>
          {/if}
          {#if given[i] && state === 'wrong'}
            <div class="given"><b>Ваш ответ</b><p>{given[i]}</p></div>
          {/if}
          <div class="key">
            <b>{q.type === 'open' ? 'Эталон' : q.type === 'errors' ? 'Ошибочные фрагменты' : 'Верный ответ'}</b>
            <p>{key}</p>
          </div>
          {#if q.type === 'open'}
            <div>
              <b>Критерии</b>
              <ul>{#each q.criteria as criterion, j (j)}<li>{criterion}</li>{/each}</ul>
            </div>
          {/if}
          {#if q.explain && !key.includes(q.explain)}
            <div class="rich">{@html richText(q.explain)}</div>
          {/if}
        </div>
      {/if}
    </div>
  {/each}
</section>

<style>
  .review { width: 100%; --gap: var(--sp-2); text-align: left; margin-top: var(--sp-2); }
  h2 { font-size: var(--text-xl); }
  .item { border-radius: var(--r-md); overflow-wrap: anywhere; }
  .expanded { border-color: color-mix(in srgb, var(--accent) 45%, var(--line)); }
  .summary { width: 100%; padding: var(--sp-3); border: 0; background: none; text-align: left; line-height: 1.4; font-size: var(--text-sm); cursor: pointer; }
  .meta { justify-content: space-between; flex-wrap: wrap; row-gap: var(--sp-1); margin-bottom: var(--sp-1); font-size: var(--text-xs); font-weight: 600; }
  .kind, .context, .chevron { color: var(--ink-3); }
  .context { margin-top: var(--sp-1); font-family: var(--font-read); font-size: var(--text-xs); }
  .state { display: inline-flex; align-items: center; gap: var(--sp-1); }
  .correct, .key b { color: var(--success); }
  .guessed { color: var(--info); }
  .partial { color: color-mix(in srgb, var(--warning) 75%, var(--ink)); }
  .wrong, .given b { color: var(--danger); }
  .skipped { color: var(--ink-2); }
  .chevron { display: grid; transition: transform var(--dur-2); }
  .expanded .chevron { transform: rotate(180deg); }
  .details { --gap: var(--sp-3); padding: var(--sp-3); border-top: 1px solid var(--line); font-size: var(--text-sm); color: var(--ink-2); }
  .details b { display: block; font-size: var(--text-xs); margin-bottom: var(--sp-1); }
  .key p, blockquote { white-space: pre-line; color: var(--ink); }
  blockquote { margin: 0; padding-left: var(--sp-3); border-left: 2px solid var(--gold); font-family: var(--font-read); }
  ol, ul { margin: 0; padding-left: var(--sp-5); }
  li + li { margin-top: var(--sp-1); }
</style>
