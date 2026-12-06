<script lang="ts">
  import type { QuestionProps } from './types';
  import type { Question } from '$lib/core/content/schema';
  import Button from '$lib/design/components/Button.svelte';
  import { haptic } from '$lib/core/platform';

  let { q, revealed, onsubmit }: QuestionProps<Extract<Question, { type: 'single' }>> = $props();
  let picked = $state<number | null>(null);
</script>

<div class="opts">
  {#each q.options as opt, i (i)}
    <button
      class="opt"
      class:sel={picked === i}
      class:right={revealed && i === q.answer}
      class:wrong={revealed && picked === i && i !== q.answer}
      disabled={revealed}
      onclick={() => {
        haptic('select');
        picked = i;
      }}
    >
      <span class="n">{String.fromCharCode(1040 + i)}</span>
      <span>{opt}</span>
    </button>
  {/each}
</div>
{#if !revealed}
  <Button full size="lg" disabled={picked === null} onclick={() => onsubmit(picked === q.answer ? 1 : 0, picked === null ? undefined : q.options[picked])}>Проверить</Button>
{/if}

<style>
  .opts { display: flex; flex-direction: column; gap: var(--sp-2); margin-bottom: var(--sp-4); }
  .opt {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    padding: 13px 15px;
    border: 1.5px solid var(--line-strong);
    border-radius: var(--r-md);
    background: var(--surface);
    text-align: left;
    font-size: var(--text-md);
    line-height: 1.38;
    cursor: pointer;
    transition: border-color 180ms ease, background-color 180ms ease, transform 160ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 180ms ease;
  }
  @media (hover: hover) {
    .opt:hover:not(:disabled) { border-color: color-mix(in srgb, var(--accent) 45%, var(--line-strong)); box-shadow: var(--shadow-1); }
  }
  .opt:active:not(:disabled) { transform: scale(0.985); }
  .n {
    width: 28px;
    height: 28px;
    flex: 0 0 auto;
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    line-height: 1;
    letter-spacing: 0;
    text-indent: 0;
    text-align: center;
    background: var(--surface-3);
    font-family: var(--font-ui);
    font-weight: 700;
    font-size: 14px;
    font-variant-numeric: lining-nums proportional-nums;
    font-feature-settings: normal;
    contain: layout paint;
    color: var(--ink-2);
    transition: background-color 180ms ease, color 180ms ease;
  }
  .sel { border-color: var(--accent); background: var(--accent-soft); }
  .sel .n { background: var(--accent); color: var(--on-accent); }
  .right { border-color: var(--success); background: var(--success-soft); }
  .right .n { background: var(--success); color: #fff; }
  .wrong { border-color: var(--danger); background: var(--danger-soft); }
  .wrong .n { background: var(--danger); color: #fff; }
</style>
