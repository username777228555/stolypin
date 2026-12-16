<script module lang="ts">
  export interface CourseFinishStep {
    title: string;
    action: string;
    href: string;
    detail?: string;
  }
</script>

<script lang="ts">
  import { ArrowRight } from '@lucide/svelte';
  import { navigate } from '$lib/core/router.svelte';
  import Button from '$lib/design/components/Button.svelte';

  interface Props {
    step?: CourseFinishStep | null;
    waiting?: boolean;
  }
  let { step = null, waiting = false }: Props = $props();

  function go(href: string) {
    navigate(href, { replace: true });
  }
</script>

<section class="finish-route" aria-label="Дальше по курсу" aria-busy={waiting}>
  {#if waiting}
    <p class="finish-detail">Готовим следующий шаг…</p>
  {:else}
    {#if step}
      <p class="eyebrow">Дальше по курсу</p>
      <h2>{step.title}</h2>
      {#if step.detail}<p class="finish-detail">{step.detail}</p>{/if}
    {/if}
    <div class="finish-buttons">
      {#if step}
        <Button class="finish-primary" iconRight={ArrowRight} onclick={() => go(step!.href)}>{step.action}</Button>
      {/if}
      <Button class="finish-back" variant={step ? 'secondary' : 'primary'} onclick={() => go('/course')}>К курсу</Button>
    </div>
  {/if}
</section>

<style>
  .finish-route {
    width: 100%;
    display: grid;
    gap: var(--sp-1);
    padding: var(--sp-3);
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--r-lg);
    text-align: left;
    overflow-wrap: anywhere;
  }
  .finish-route h2 { font-size: var(--text-lg); line-height: 1.2; text-wrap: pretty; }
  .finish-detail { font-size: var(--text-xs); color: var(--ink-2); line-height: 1.4; }
  .finish-buttons { display: flex; flex-wrap: wrap; gap: var(--sp-2); margin-top: var(--sp-1); }
  .finish-buttons :global(.btn) {
    min-height: 44px;
    height: auto;
    max-width: 100%;
    padding: var(--sp-1) var(--sp-2);
    white-space: normal;
    font-size: var(--text-sm);
    line-height: 1.2;
  }
  .finish-buttons :global(.finish-primary) { flex: 1 1 9.5rem; }
  .finish-buttons :global(.finish-back) { flex: 1 1 5.5rem; }
</style>
