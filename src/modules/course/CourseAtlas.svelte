<script module lang="ts">
  export interface CourseAtlasEntry {
    id: string;
    short: string;
    range: string;
    coreDone: number;
    coreTotal: number;
    extraTotal: number;
  }
</script>

<script lang="ts">
  import { tick } from 'svelte';
  import { Check, ChevronDown, List, RotateCcw } from '@lucide/svelte';
  import { pluralN, WORDS } from '$lib/core/utils/format';

  interface Props {
    epochs: CourseAtlasEntry[];
    selected: string | null;
    active: string | null;
    courseDone: number;
    courseTotal: number;
    onselect: (period: string | null, anchor?: () => HTMLButtonElement | undefined) => void;
  }
  let { epochs, selected, active, courseDone, courseTotal, onselect }: Props = $props();
  const uid = $props.id();
  let indexOpen = $state(false);
  let rail: HTMLDivElement | undefined = $state();
  let indexToggle: HTMLButtonElement | undefined = $state();

  function cardFor(id: string) {
    return rail?.querySelector<HTMLButtonElement>(`[data-era="${CSS.escape(id)}"]`);
  }

  $effect(() => {
    const target = selected ?? active;
    const strip = rail;
    if (!target || !strip) return;
    const frame = requestAnimationFrame(() => {
      const card = cardFor(target);
      if (!card || strip.scrollWidth <= strip.clientWidth) return;
      const stripBox = strip.getBoundingClientRect();
      const cardBox = card.getBoundingClientRect();
      if (cardBox.left < stripBox.left || cardBox.right > stripBox.right) {
        // Reveal the chosen card in the horizontal frame without moving the page.
        strip.scrollLeft += cardBox.left - stripBox.left - (strip.clientWidth - cardBox.width) / 2;
      }
    });
    return () => cancelAnimationFrame(frame);
  });

  function choosePeriod(period: string | null) {
    onselect(period, period ? () => cardFor(period) ?? undefined : undefined);
  }

  async function pickFromIndex(period: string | null) {
    choosePeriod(period);
    indexOpen = false;
    await tick();
    (period ? cardFor(period) : indexToggle)?.focus({ preventScroll: true });
  }
</script>

<section class="course-atlas" aria-labelledby={uid + '-title'}>
  <div class="atlas-head">
    <div>
      <h2 id={uid + '-title'}>Карта эпох</h2>
      <p>{pluralN(epochs.length, ['эпоха', 'эпохи', 'эпох'])}{#if courseTotal}{' · '}<span class="num">{courseDone} из {courseTotal}</span> основных{/if}</p>
    </div>
    <button type="button" class="atlas-toggle" bind:this={indexToggle}
      aria-expanded={indexOpen} aria-controls={uid + '-index'} onclick={() => (indexOpen = !indexOpen)}>
      <List size={16} aria-hidden="true" />
      <span>Все эпохи</span>
      <ChevronDown size={14} class="atlas-chevron" aria-hidden="true" />
    </button>
  </div>

  <div class="atlas-index" id={uid + '-index'} hidden={!indexOpen}>
    <button type="button" class="atlas-reset" onclick={() => pickFromIndex(null)}>
      <RotateCcw size={15} aria-hidden="true" /> Показать весь курс
    </button>
    <div class="atlas-index-grid">
      {#each epochs as epoch, i (epoch.id)}
        <button type="button" class="atlas-index-era" aria-pressed={selected === epoch.id}
          onclick={() => pickFromIndex(epoch.id)}>
          <span class="num atlas-number" aria-hidden="true">{i + 1}</span>
          <span><strong>{epoch.short}</strong><small>{epoch.range}</small></span>
          {#if selected === epoch.id}<Check size={15} aria-hidden="true" />{/if}
        </button>
      {/each}
    </div>
  </div>

  <div class="atlas-rail" role="group" aria-label="Эпохи курса" bind:this={rail} hidden={indexOpen}>
    {#each epochs as epoch, i (epoch.id)}
      <button type="button" class="atlas-era" class:current={epoch.id === active}
        data-era={epoch.id} aria-pressed={selected === epoch.id}
        onclick={() => choosePeriod(selected === epoch.id ? null : epoch.id)}>
        <span class="atlas-era-meta">
          <span class="num atlas-number" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
          {#if epoch.id === active}<span class="atlas-now">Сейчас</span>{/if}
          {#if selected === epoch.id}<Check size={14} class="atlas-selected" aria-hidden="true" />{/if}
        </span>
        <strong>{epoch.short}</strong>
        {#if epoch.coreTotal}
          <span class="atlas-meter" aria-hidden="true"><span style:width={`${epoch.coreDone / epoch.coreTotal * 100}%`}></span></span>
          <small class="num">{epoch.coreDone} из {epoch.coreTotal} основных</small>
        {:else}
          <small class="atlas-extra">{pluralN(epoch.extraTotal, WORDS.lesson)} вне основного маршрута</small>
        {/if}
      </button>
    {/each}
  </div>
</section>

<style>
  .course-atlas { margin-top: var(--sp-2); overflow-wrap: anywhere; }
  .atlas-head { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: var(--sp-1) var(--sp-2); }
  .atlas-head h2 { font-size: var(--text-xl); }
  .atlas-head p { color: var(--ink-2); font-size: var(--text-xs); }
  .atlas-toggle, .atlas-reset {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-1);
    min-height: 44px;
    max-width: 100%;
    padding: var(--sp-1) 0;
    background: transparent;
    border: 0;
    text-align: left;
    color: var(--accent);
    font-size: var(--text-xs);
    font-weight: 700;
    cursor: pointer;
  }
  .atlas-toggle :global(svg), .atlas-reset :global(svg) { flex: none; }
  .atlas-toggle[aria-expanded='true'] :global(.atlas-chevron) { transform: rotate(180deg); }
  .atlas-index {
    display: grid;
    gap: var(--sp-1);
    margin-top: var(--sp-2);
    padding: var(--sp-1) var(--sp-2) var(--sp-2);
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--r-md);
  }
  .atlas-index[hidden] { display: none; }
  .atlas-index-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 8.5rem), 1fr)); gap: var(--sp-1); }
  .atlas-index-era {
    display: flex;
    align-items: flex-start;
    gap: var(--sp-1);
    min-height: 44px;
    min-width: 0;
    padding: var(--sp-1);
    background: var(--surface-2);
    border: 1px solid transparent;
    border-radius: var(--r-sm);
    color: var(--ink);
    text-align: left;
    font-size: var(--text-xs);
    line-height: 1.28;
    cursor: pointer;
  }
  .atlas-index-era small { display: block; color: var(--ink-2); font-size: var(--text-2xs); }
  .atlas-index-era :global(svg) { flex: none; margin-left: auto; color: var(--accent); }
  .atlas-rail {
    display: flex;
    align-items: stretch;
    gap: var(--sp-2);
    overflow-x: auto;
    scrollbar-width: thin;
    scroll-snap-type: x proximity;
    scroll-padding-inline: 2px;
    overscroll-behavior-x: contain;
    margin-top: var(--sp-1);
    padding: 2px 2px var(--sp-1);
  }
  .atlas-rail[hidden] { display: none; }
  .atlas-era {
    flex: 0 0 clamp(8.15rem, 37vw, 9.5rem);
    display: grid;
    align-content: start;
    gap: 3px;
    min-height: 102px;
    min-width: 0;
    padding: var(--sp-2);
    scroll-snap-align: start;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--r-md);
    text-align: left;
    color: var(--ink);
    cursor: pointer;
  }
  .atlas-era.current {
    background: color-mix(in srgb, var(--accent-soft) 64%, var(--surface));
    border-color: color-mix(in srgb, var(--accent) 46%, var(--line));
  }
  .atlas-era[aria-pressed='true'], .atlas-index-era[aria-pressed='true'] {
    border-color: var(--accent);
    box-shadow: inset 0 0 0 1px var(--accent);
  }
  .atlas-era-meta { display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-1); color: var(--ink-2); font-size: var(--text-2xs); font-weight: 650; }
  .atlas-number { letter-spacing: .08em; color: var(--ink-2); flex: none; }
  .atlas-now { color: var(--accent); }
  .atlas-era :global(.atlas-selected) { color: var(--accent); margin-left: auto; }
  .atlas-era strong { font-size: var(--text-sm); line-height: 1.2; min-height: 2.35em; }
  .atlas-meter { height: 4px; border-radius: var(--r-full); background: var(--surface-3); }
  .atlas-meter > span { display: block; height: 100%; border-radius: inherit; background: var(--accent); }
  .atlas-era small { color: var(--ink-2); font-size: var(--text-2xs); line-height: 1.3; }
  .atlas-era .atlas-extra { align-self: end; }
</style>
