<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { ArrowRight, PencilLine, RotateCcw } from '@lucide/svelte';
  import Button from '$lib/design/components/Button.svelte';
  import { confirmDialog } from '$lib/core/ui.svelte';
  import type { ComparisonCase } from './cases';
  import {
    emptyComparison, filledFields, loadComparison, MAX_ANSWER, persistComparison,
    type DraftStep, type Field,
  } from './draft';

  let { task }: { task: ComparisonCase } = $props();

  // The router remounts this view for each case. Read before the first keystroke.
  const initial = untrack(() => loadComparison(task));
  let answers = $state(initial.answers);
  let step = $state<DraftStep>(initial.step);
  let reviewing = $state(false);
  let checked = $state([false, false, false]);
  let saveUnavailable = $state(false);
  let workHeading: HTMLHeadingElement | undefined = $state();
  let reviewHeading: HTMLHeadingElement | undefined = $state();
  const labels = ['Тезис', 'Пара 1', 'Пара 2'] as const;
  const filled = $derived(filledFields(answers));
  const pairKeys = $derived(step === 1 ? ['a1', 'b1'] as const : ['a2', 'b2'] as const);
  const checks = $derived([
    'Тезис показывает конкретное ' + task.kind.toLowerCase() + ' по заданному признаку.',
    'В каждой из двух пар я сопоставил факт об А с фактом о Б.',
    'Факты точны, а вторая пара не повторяет первую.',
  ]);

  function save() {
    saveUnavailable = !persistComparison(task, { answers, step });
  }

  function updateField(key: Field, value: string) {
    answers[key] = value.slice(0, MAX_ANSWER);
    checked = [false, false, false];
    save();
  }

  async function focusStage() {
    await tick();
    const heading = reviewing ? reviewHeading : workHeading;
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: 'start' });
  }

  async function selectStep(next: DraftStep) {
    if (!reviewing && step === next) return;
    step = next;
    reviewing = false;
    save();
    await focusStage();
  }

  async function review() {
    reviewing = true;
    save();
    await focusStage();
  }

  async function clear() {
    if (!filled) return;
    const ok = await confirmDialog('Очистить черновик?', {
      message: 'Записи по этой теме будут удалены с этого устройства.',
      ok: 'Очистить',
      danger: true,
    });
    if (!ok) return;
    answers = emptyComparison().answers;
    checked = [false, false, false];
    reviewing = false;
    step = 0;
    save();
    await focusStage();
  }
</script>

{#snippet field(key: Field, label: string, context: string, placeholder: string)}
  <div class="field">
    <label for={'compare-' + key}>{label}</label>
    <p id={'hint-' + key}>{context}</p>
    <textarea
      id={'compare-' + key}
      aria-describedby={'hint-' + key}
      rows={3}
      maxlength={MAX_ANSWER}
      {placeholder}
      value={answers[key]}
      oninput={(event) => updateField(key, event.currentTarget.value)}
    ></textarea>
  </div>
{/snippet}

{#snippet comparisonPair(first: Field, second: Field, number: number)}
  <section class="output-pair" aria-label={'Обоснование ' + number}>
    <h3>Обоснование {number}</h3>
    <p><strong>А:</strong> {answers[first].trim() || 'Факт не записан'}</p>
    <p><strong>Б:</strong> {answers[second].trim() || 'Факт не записан'}</p>
  </section>
{/snippet}

<article class="compare-task surface" aria-labelledby="compare-task-title">
  <p class="eyebrow compare-kind">{task.kind}</p>
  <h2 id="compare-task-title">{task.title}</h2>
  <p class="axis"><strong>Признак:</strong> {task.criterion}</p>
  <div class="subjects">
    {#each task.axes as subject, i (subject)}
      <div><b aria-hidden="true">{i === 0 ? 'А' : 'Б'}</b><span>{subject}</span></div>
    {/each}
  </div>
  <p class="prompt">{task.prompt}</p>
</article>

{#if reviewing}
  <section class="work surface" aria-labelledby="comparison-review">
    <p class="eyebrow">Ответ по условию</p>
    <h2 id="comparison-review" bind:this={reviewHeading} tabindex="-1">Ваше сравнение</h2>
    {#if filled < 5}
      <p class="help">Черновик не заполнен полностью. Можно свериться с примером или дополнить ответ.</p>
    {:else}
      <p class="help">В бланке запишите тезис и два обоснования. Соедините факты из каждой пары в связное сравнение.</p>
    {/if}
    <section class="output-pair" aria-label="Тезис">
      <h3>Тезис</h3>
      <p>{answers.thesis.trim() || 'Тезис не записан'}</p>
    </section>
    {@render comparisonPair('a1', 'b1', 1)}
    {@render comparisonPair('a2', 'b2', 2)}
    <div class="back-to-draft">
      <Button variant="secondary" icon={PencilLine} onclick={() => selectStep(step)}>К черновику</Button>
    </div>
  </section>

  <section class="work surface" aria-labelledby="comparison-check">
    <h2 id="comparison-check">Самопроверка</h2>
    <p class="help">Проверьте смысл и точность фактов. Другой обоснованный ответ тоже возможен. Автоматической оценки нет.</p>
    <ul class="check-list">
      {#each checks as item, i (item)}
        <li><label><input type="checkbox" bind:checked={checked[i]} /><span>{item}</span></label></li>
      {/each}
    </ul>
    <details>
      <summary>Показать пример ответа</summary>
      <p><strong>Тезис:</strong> {task.model.thesis}</p>
      {#each task.model.pairs as pair, i (pair)}
        <p><strong>Обоснование {i + 1}:</strong> {pair}</p>
      {/each}
      <p class="tip"><strong>Не перепутайте:</strong> {task.pitfall}</p>
    </details>
    <details>
      <summary>Источники к заданию</summary>
      <ul class="references">
        {#each task.references as source (source.url)}
          <li>
            <a href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a>
            <span>{source.locator}</span>
          </li>
        {/each}
      </ul>
    </details>
  </section>
{:else}
  <section class="work surface" aria-labelledby="comparison-step">
    <div class="stage-note"><span class="eyebrow">Черновик · шаг {step + 1} из 3</span><span>{filled}/5 полей</span></div>
    <nav class="step-nav" aria-label="Шаги черновика">
      {#each labels as label, i (label)}
        <button type="button" class:current={step === i} aria-current={step === i ? 'step' : undefined} onclick={() => selectStep(i as DraftStep)}>{label}</button>
      {/each}
    </nav>
    <h2 id="comparison-step" bind:this={workHeading} tabindex="-1">{step === 0 ? 'Сформулируйте тезис' : 'Подберите факты: пара ' + step}</h2>
    {#if step === 0}
      <p class="help">Назовите, в чём именно {task.kind === 'Сходство' ? 'сходство' : 'различие'} А и Б. Достаточно одного предложения.</p>
      {@render field('thesis', 'Ваш тезис', 'Опирайтесь на признак из условия.', task.kind === 'Сходство' ? 'И в А, и в Б…' : 'В А…, а в Б…')}
    {:else}
      <p class="help">{step === 1 ? 'Приведите по одному конкретному факту для А и Б. Они должны относиться к одному аспекту.' : 'Найдите ещё один аспект того же признака. Не повторяйте факты из первой пары.'}</p>
      {@render field(pairKeys[0], 'Факт об А', task.axes[0], 'Запишите конкретную деталь…')}
      {@render field(pairKeys[1], 'Факт о Б', task.axes[1], 'Сопоставьте с фактом об А…')}
    {/if}
    <div class="stage-actions">
      {#if step < 2}
        <Button full iconRight={ArrowRight} onclick={() => selectStep((step + 1) as DraftStep)}>{step === 0 ? 'К первой паре' : 'Ко второй паре'}</Button>
      {:else}
        <Button full iconRight={ArrowRight} onclick={review}>Собрать ответ</Button>
      {/if}
      {#if step > 0}
        <Button full variant="ghost" onclick={() => selectStep((step - 1) as DraftStep)}>Предыдущий шаг</Button>
      {/if}
    </div>
  </section>
{/if}

{#if saveUnavailable}
  <p class="status" role="status">Не получилось сохранить черновик. Записи доступны, пока эта страница открыта.</p>
{:else if filled > 0}
  <p class="status">Черновик сохранён на этом устройстве.</p>
{/if}

{#if filled > 0}
  <div class="reset">
    <Button size="sm" variant="ghost" icon={RotateCcw} onclick={clear}>Очистить черновик</Button>
  </div>
{/if}

<style>
  .compare-task, .work {
    margin-top: var(--sp-4);
    min-width: 0;
    padding: clamp(12px, 4vw, 20px);
    border: 1px solid var(--line);
    border-radius: var(--r-xl);
    background: var(--surface);
  }
  .compare-task { border-top: 3px solid var(--accent); }
  .compare-kind { color: var(--accent); margin: 0 0 4px; }
  .compare-task h2, .work h2 { margin: 3px 0 7px; font-family: var(--font-read); font-size: var(--text-xl); line-height: 1.2; }
  .work h2 { scroll-margin-top: calc(var(--safe-top) + var(--header-h) + var(--winter-top-pad, 0px) + 32px); }
  .work h2:focus { outline: none; }
  .axis, .prompt { margin: 7px 0; color: var(--ink-2); font-size: var(--text-sm); }
  .prompt:last-child { margin-bottom: 0; }
  .subjects { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; margin: 10px 0; }
  .subjects > div { background: var(--surface-2); display: grid; align-content: start; gap: 4px; border-radius: var(--r-md); padding: 8px; min-width: 0; font-size: var(--text-xs); line-height: 1.35; }
  .subjects b { color: var(--accent); font-family: var(--font-read); font-size: var(--text-md); }
  .stage-note { display: flex; justify-content: space-between; gap: 6px; flex-wrap: wrap; color: var(--ink-2); font-size: var(--text-xs); }
  .step-nav { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px; margin: 8px 0 14px; }
  .step-nav button { min-width: 0; min-height: 44px; padding: 5px; background: var(--surface-2); border: 1px solid var(--line); border-radius: var(--r-md); font: inherit; font-size: var(--text-xs); font-weight: 650; cursor: pointer; color: var(--ink); }
  .step-nav button.current { background: var(--accent-soft); border-color: var(--accent); color: var(--accent); }
  .step-nav button:focus-visible, textarea:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .help { margin: 0 0 11px; color: var(--ink-2); font-size: var(--text-sm); }
  .field { display: grid; gap: 3px; margin: 10px 0 12px; }
  .field label { color: var(--ink); font-size: var(--text-sm); font-weight: 700; }
  .field p { color: var(--ink-2); font-size: var(--text-xs); margin: 0; }
  textarea {
    resize: vertical;
    width: 100%;
    min-width: 0;
    min-height: 73px;
    max-height: 50vh;
    padding: 9px;
    border: 1px solid var(--line-strong);
    border-radius: var(--r-md);
    background: var(--surface-2);
    color: var(--ink);
    font: inherit;
    font-size: max(16px, var(--text-sm));
    line-height: 1.4;
  }
  textarea::placeholder { color: var(--ink-3); }
  .stage-actions { display: grid; gap: 4px; }
  .output-pair { min-width: 0; padding: 8px 10px; margin: 9px 0; background: var(--surface-2); border-left: 2px solid var(--accent); border-radius: 0 var(--r-md) var(--r-md) 0; }
  .output-pair h3 { margin: 0 0 4px; color: var(--ink); font-size: var(--text-sm); }
  .output-pair p { margin: 3px 0; color: var(--ink-2); font-size: var(--text-sm); white-space: pre-wrap; }
  .back-to-draft { margin-top: 12px; }
  .check-list, .references { display: grid; gap: 6px; padding: 0; margin: 7px 0; list-style: none; }
  .check-list label { min-height: 44px; cursor: pointer; display: flex; gap: 8px; align-items: center; padding: 5px 2px; font-size: var(--text-sm); }
  .check-list input { flex: 0 0 auto; width: 20px; height: 20px; accent-color: var(--accent); }
  details { margin-top: 8px; padding: 8px; border: 1px solid var(--line); border-radius: var(--r-md); font-size: var(--text-sm); }
  details summary { cursor: pointer; color: var(--ink); font-weight: 650; }
  details p { margin: 8px 0; }
  .references li { display: grid; gap: 3px; }
  .references a { color: var(--accent); text-decoration: underline; text-underline-offset: .17em; }
  .references span, .tip, .status { color: var(--ink-2); }
  .status { margin: 9px 0 3px; font-size: var(--text-xs); }
  .reset { margin: 5px 0 0; }
</style>
