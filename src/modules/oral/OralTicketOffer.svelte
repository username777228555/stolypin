<script lang="ts">
  import { tick } from 'svelte';
  import { Ticket } from '@lucide/svelte';
  import Button from '$lib/design/components/Button.svelte';
  import { hasOralDraft, loadOralDraft } from './draft';
  import { proposeOralTicket, type OralTicket } from './ticket';
  import { ORAL_TOPICS } from './topics';

  let { timed = false }: { timed?: boolean } = $props();
  let offer = $state<OralTicket>();
  let title = $state<HTMLHeadingElement>();
  const resume = $derived(offer ? hasOralDraft(loadOralDraft({ ...offer.topic, timed: offer.timed })) : false);

  async function propose() {
    offer = proposeOralTicket(ORAL_TOPICS, timed, offer?.topic.id);
    await tick();
    title?.scrollIntoView({ block: 'nearest' });
  }
</script>

<div class="ticket-offer">
  <Button full variant="soft" icon={Ticket} label={timed ? (offer ? 'Другой билет по времени' : 'Предложить билет по времени') : undefined} onclick={propose}>
    {offer ? 'Другой билет' : 'Предложить билет'}
  </Button>
  {#if offer}
    {@const topic = offer.topic}
    <article class="proposal" aria-label={timed ? 'Билет по времени' : 'Билет без таймера'}>
      <p class="eyebrow">Предложение · {timed ? 'по времени' : 'без таймера'}</p>
      <h3 bind:this={title} aria-live="polite">{topic.title}</h3>
      <p class="source"><strong>Источник:</strong> {topic.source.title} <small>{topic.source.date}</small></p>
      {#if timed && resume}
        <p>Откроется тот же черновик. Уже запущенный отсчёт не начнётся заново.</p>
      {:else if timed}
        <p>Материал откроется после кнопки «Начать подготовку». Открытие билета не запустит таймер.</p>
      {:else}
        <p><strong>Задание:</strong> {topic.prompt}</p>
      {/if}
      {#if resume && !timed}<p class="resume">Есть черновик этой темы в выбранном режиме.</p>{/if}
      <Button full variant="secondary" href={offer.href}>{resume ? 'Продолжить' : 'Открыть билет'}</Button>
    </article>
  {/if}
</div>

<style>
  .ticket-offer { display: grid; gap: 7px; min-width: 0; }
  .proposal { min-width: 0; padding: 10px 12px; background: var(--surface-2); border: 1px solid var(--line); border-left: 3px solid var(--accent); border-radius: var(--r-md); }
  .proposal .eyebrow { color: var(--accent); font-weight: 680; margin: 0; }
  .proposal h3 { margin: 3px 0 7px; color: var(--ink); font-family: var(--font-read); font-size: var(--text-md); line-height: 1.25; scroll-margin-top: calc(var(--safe-top) + var(--header-h) + var(--winter-top-pad, 0px) + 32px); }
  .proposal p { margin: 0 0 7px; color: var(--ink-2); font-size: var(--text-sm); }
  .proposal p strong { color: var(--ink); }
  .proposal .source small { display: block; color: var(--ink-3); font-size: var(--text-xs); }
  .proposal .resume { color: var(--accent); font-size: var(--text-xs); }
</style>
