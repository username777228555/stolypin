<script lang="ts">
  import type { Question } from '$lib/core/content/schema';
  import { SKILL_LABELS, type Skill } from '$lib/core/mastery';
  import { pluralN, WORDS } from '$lib/core/utils/format';
  import { skillLoss } from './skill-loss';

  let { questions, scores }: {
    questions: readonly (Question & { skill?: Skill })[];
    scores: readonly (number | undefined)[];
  } = $props();
  const losses = $derived(skillLoss(questions, scores));
  const formatted = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
  const show = (n: number) => formatted.format(n);
</script>

{#if losses.total > Number.EPSILON}
  <section class="skill-loss stack">
    <h2>Где потеряны баллы</h2>
    <p>Потеряно: <strong class="num">{show(losses.total)}</strong> из {questions.length}. Это шкала тренировки: максимум 1 за задание, не оценка олимпиады.</p>
    {#if losses.rows.length}
      <ul class="stack">
        {#each losses.rows as row (row.skill)}
          <li><span>{SKILL_LABELS[row.skill].title}</span> <strong class="num">{show(row.lost)} из {row.possible}</strong></li>
        {/each}
      </ul>
    {/if}
    {#if losses.untagged > Number.EPSILON}<p>Без надёжной метки навыка: <strong class="num">{show(losses.untagged)}</strong>.</p>{/if}
    {#if losses.unanswered}<p>Без ответа: {pluralN(losses.unanswered, WORDS.question)}. Пропуски не отнесены к навыкам.</p>{/if}
    {#if losses.openSelfChecked}<p>Развёрнутые ответы учтены по вашей самопроверке.</p>{/if}
  </section>
{/if}

<style>
  .skill-loss { width: 100%; max-width: 720px; text-align: left; padding: var(--sp-4); background: var(--surface); border: 1px solid var(--line); border-radius: var(--r-lg); --gap: var(--sp-2); }
  .skill-loss h2 { font-size: var(--text-lg); }
  .skill-loss p, .skill-loss ul { font-size: var(--text-sm); margin: 0; }
  .skill-loss ul { list-style: none; padding: 0; }
  .skill-loss li { display: flex; justify-content: space-between; gap: var(--sp-2); }
  .skill-loss li strong { white-space: nowrap; }
</style>
