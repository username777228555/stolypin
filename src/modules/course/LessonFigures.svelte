<script lang="ts">
  /**
   * Pictures inside a lesson text, after the paragraph that mentions them (`lessonFigures` in text.ts): a work of
   * culture, an event, a portrait. Each fills the width at its own proportions (up to most of the screen height);
   * several in a row scroll sideways. A tap opens it full screen with zoom and the credit; «Карточка» opens the
   * entity sheet, as a link in the text does.
   *
   *   <LessonFigures figs={figures[i][k]} onopen={(id) => openSheet(…)} />
   */
  import { fade, scale } from 'svelte/transition';
  import { X, ChevronLeft, ChevronRight, ArrowRight } from '@lucide/svelte';
  import Button from '$lib/design/components/Button.svelte';
  import ZoomImage from '$lib/design/components/ZoomImage.svelte';
  import ImageCredit from '$lib/components/ImageCredit.svelte';
  import { kb } from '$lib/core/content/kb.svelte';
  import { formatSpan } from '$lib/core/utils/format';
  import { haptic } from '$lib/core/platform';
  import { router } from '$lib/core/router.svelte';
  import type { Figure } from './text';

  interface Props {
    figs: Figure[];
    /** Open the entity sheet (same as a `[[link]]` in the text). */
    onopen: (id: string) => void;
  }
  let { figs, onopen }: Props = $props();
  let open = $state<number | null>(null);
  let busy = $state(false);
  let closeButton: HTMLButtonElement | undefined = $state();
  let opener: HTMLButtonElement | undefined;
  let downX = 0;
  const cur = $derived(open === null ? undefined : figs[open]);
  function show(i: number) {
    haptic('tap');
    open = (i + figs.length) % figs.length;
  }
  function dismiss() {
    open = null;
    if (opener?.isConnected) opener.focus({ preventScroll: true });
    opener = undefined;
  }

  $effect(() => {
    if (!closeButton) return;
    closeButton.focus({ preventScroll: true });
    return router.addBackGuard(() => {
      if (open === null) return false;
      dismiss();
      return true;
    });
  });

  function onKey(e: KeyboardEvent) {
    if (open === null || e.defaultPrevented) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      dismiss();
    } else if (e.target instanceof Element && e.target.closest('.viewer') === closeButton?.parentElement) {
      if (e.key === 'ArrowRight') show(open + 1);
      else if (e.key === 'ArrowLeft') show(open - 1);
    }
  }
  /** «Иван Шишкин, 1889» — who made it and when; an event — its year, a portrait — the years of life. */
  function sub(f: Figure): string {
    const e = kb.get(f.id);
    if (!e) return '';
    if (e.kind === 'culture') {
      const c = e.item;
      const who = c.authorName ?? (c.authors?.length ? c.authors.map((a) => kb.title(a)).join(', ') : '');
      return [who, formatSpan(c.year, c.endYear, c.circa)].filter(Boolean).join(', ');
    }
    if (e.kind === 'event') return String(e.item.year);
    if (e.kind === 'person' && (e.item.born || e.item.died)) return `${e.item.born ?? '?'}–${e.item.died ?? ''}`;
    return '';
  }
</script>

<svelte:window onkeydown={onKey} />

{#if figs.length}
  <div class="figs" class:one={figs.length === 1}>
    {#each figs as f, i (f.id)}
      <figure>
        <button type="button" class="pic" onclick={(e) => { opener = e.currentTarget; show(i); }} aria-haspopup="dialog" aria-label="Открыть: {f.title}">
          <img src={f.src} alt={f.title} loading="lazy" decoding="async" />
          {#if figs.length > 1}<span class="count num">{i + 1} / {figs.length}</span>{/if}
        </button>
        <figcaption><b>{f.title}</b>{#if sub(f)}<span class="muted"> · {sub(f)}</span>{/if}</figcaption>
      </figure>
    {/each}
  </div>
{/if}

{#if cur && open !== null}
  <div class="viewer" transition:fade={{ duration: 180 }} role="dialog" tabindex="-1" aria-label={cur.title}
    onpointerdown={(e) => (downX = e.clientX)}
    onpointerup={(e) => { const dx = e.clientX - downX; if (!busy && figs.length > 1 && Math.abs(dx) > 60) show(open! + (dx < 0 ? 1 : -1)); }}>
    <button class="close" bind:this={closeButton} aria-label="Закрыть" onclick={dismiss}><X size={22} /></button>
    {#key cur.id}
      <div class="stage" in:scale={{ start: 0.97, duration: 240 }}>
        <ZoomImage src={cur.src} alt={cur.title} height="var(--viewer-photo-height)" bind:busy />
        <div class="info">
          <h3>{cur.title}</h3>
          {#if sub(cur)}<p class="date num">{sub(cur)}</p>{/if}
          <ImageCredit info={cur.info} light shown={[cur.title, sub(cur)]} />
          <Button variant="gold" size="sm" iconRight={ArrowRight} onclick={() => { const id = cur.id; dismiss(); onopen(id); }}>Карточка</Button>
        </div>
      </div>
    {/key}
    {#if figs.length > 1}
      <button class="nav prev" aria-label="Предыдущая" onclick={() => show(open! - 1)}><ChevronLeft size={26} /></button>
      <button class="nav next" aria-label="Следующая" onclick={() => show(open! + 1)}><ChevronRight size={26} /></button>
    {/if}
  </div>
{/if}

<style>
  /* Gallery-grade figure framing with warm hairline mat and smooth hover zoom */
  .figs { display: flex; align-items: flex-start; gap: var(--sp-3); overflow-x: auto; scroll-snap-type: x mandatory; margin: var(--sp-2) calc(-1 * var(--sp-1)) var(--sp-5); padding: 4px var(--sp-1) 8px; scrollbar-width: none; font-family: var(--font-ui, inherit); }
  .figs::-webkit-scrollbar { display: none; }
  figure { margin: 0; flex: 0 0 88%; scroll-snap-align: center; display: flex; flex-direction: column; gap: 8px; }
  .one figure { flex-basis: 100%; }
  .pic {
    position: relative;
    display: block;
    width: 100%;
    padding: 0;
    border: 1px solid color-mix(in srgb, var(--line-strong) 55%, transparent);
    border-radius: var(--r-lg);
    overflow: hidden;
    cursor: zoom-in;
    background: var(--surface-2, var(--surface));
    box-shadow: var(--shadow-2);
    transition: box-shadow 220ms cubic-bezier(0.22, 1, 0.36, 1), transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  .pic:active { transform: scale(0.99); }
  .pic img {
    display: block;
    width: 100%;
    height: auto;
    max-height: min(72dvh, 760px);
    object-fit: contain;
    transition: transform 420ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  @media (hover: hover) {
    .pic:hover { box-shadow: var(--shadow-3); }
    .pic:hover img { transform: scale(1.02); }
  }
  .count {
    position: absolute;
    right: 10px;
    top: 10px;
    padding: 3px 9px;
    border-radius: var(--r-full);
    background: rgba(20, 14, 9, 0.56);
    backdrop-filter: blur(10px);
    -webkit-backdrop-filter: blur(10px);
    color: #f3eadb;
    font-size: 11px;
    font-weight: 700;
  }
  figcaption { font-size: var(--text-xs); line-height: 1.42; color: var(--ink-2); padding: 0 2px; }
  figcaption b { color: var(--ink); font-weight: 650; }
  .viewer {
    /* The lesson's stacking context is below the tabs; keep their area out of the viewer's scrollport. */
    --viewer-bottom: calc(var(--tabbar-h) + var(--safe-bottom) + var(--sp-2));
    --viewer-top: calc(var(--safe-top) + 56px);
    /* Leave part of a short screen available for the caption and a vertical swipe outside the zoom stage. */
    --viewer-photo-height: min(64dvh, 600px, max(160px, calc(100dvh - var(--viewer-bottom) - var(--viewer-top) - 184px)));
    position: fixed;
    inset: 0 0 var(--viewer-bottom);
    z-index: 80;
    background: radial-gradient(120% 90% at 50% 20%, #2b2016, #0d0906);
    /* Keep the same dark backing under the tabs without covering their hit targets. */
    box-shadow: 0 var(--viewer-bottom) 0 #0d0906;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: var(--viewer-top) var(--sp-4) var(--sp-6);
    touch-action: pan-y;
  }
  .stage { max-width: 760px; margin: 0 auto; display: flex; flex-direction: column; gap: var(--sp-3); }
  .info { color: #f3eadb; display: flex; flex-direction: column; gap: var(--sp-2); align-items: flex-start; }
  .info h3 { font-family: var(--font-display); font-size: var(--text-xl); color: #fff8ea; margin: 0; }
  .info .date { margin: 0; font-weight: 700; color: #f0cf82; }
  .close, .nav { position: fixed; z-index: 81; border: 1px solid rgba(255, 240, 210, 0.22); background: rgba(20, 14, 9, 0.55); color: #f3eadb; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); transition: background-color 160ms ease, transform 140ms ease; }
  .close:hover, .nav:hover { background: rgba(20, 14, 9, 0.78); }
  .close:active, .nav:active { transform: scale(0.94); }
  .close { top: calc(var(--safe-top) + 10px); right: 12px; width: 42px; height: 42px; border-radius: 50%; }
  .nav { top: 38%; width: 40px; height: 56px; border-radius: 14px; }
  .prev { left: 6px; }
  .next { right: 6px; }
</style>
