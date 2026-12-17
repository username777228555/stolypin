<script lang="ts">
  import ZoomImage from '$lib/design/components/ZoomImage.svelte';
  import { kb } from '$lib/core/content/kb.svelte';
  import { VISUAL_SOURCE_COLLECTION, matchesReviewedVisualAsset, type VisualSourceRecord } from './visual-source-manifest';
  import bilibin from './visual-sources-media/bilibin-donkey-1906.jpeg';

  let opened = $state<Record<string, boolean>>({});

  function imageFor(entry: VisualSourceRecord): string | undefined {
    if (entry.media.kind === 'local') return bilibin;
    void kb.version;
    const entity = kb.get(entry.media.id);
    return entity?.kind === 'event' && matchesReviewedVisualAsset(entry.media, kb.pack(entity.pack), entity.item.image)
      ? kb.imageOf(entity)
      : undefined;
  }
</script>

<section class="collection" aria-labelledby="visual-sources-heading">
  <header>
    <h2 tabindex="-1" id="visual-sources-heading">Дата и контекст</h2>
    <p>Четыре предмета, которые можно рассмотреть. Сначала найдите улику на изображении, затем откройте разбор.</p>
  </header>

  {#each VISUAL_SOURCE_COLLECTION as entry (entry.id)}
    <details class="artifact" data-artifact={entry.id}
      ontoggle={(e) => { opened[entry.id] = e.currentTarget.open; }}>
      <summary>
        <span class="genre">{entry.genre}</span>
        <strong>{entry.heading}</strong>
      </summary>
      {#if opened[entry.id]}
        {@const src = imageFor(entry)}
        <div class="artifact-inner">
          <p class="prompt">{entry.prompt}</p>
          {#if src}
            <ZoomImage {src} alt={entry.alt} height="min(54dvh, 360px)" fit />
          {:else}
            <p class="unavailable">{entry.alt} Изображение недоступно; разбор можно прочитать.</p>
          {/if}
          <details class="readout">
            <summary>Открыть дату и контекст</summary>
            <div class="readout-body">
              <strong class="name">{entry.title}</strong>
              <p class="date">{entry.date}</p>
              <p>{entry.context}</p>
              <p><strong>Предел источника.</strong> {entry.limit}</p>
              <footer class="credits">
                <p>{entry.credit}</p>
                <p>{entry.rights}</p>
                <p class="credit-links">
                  <a href={entry.sourceHref} target="_blank" rel="noopener noreferrer">{entry.sourceLabel}</a>
                  <a href={entry.imageHref} target="_blank" rel="noopener noreferrer">Оригинал репродукции и права</a>
                </p>
              </footer>
            </div>
          </details>
        </div>
      {/if}
    </details>
  {/each}
</section>

<style>
  .collection {
    display: grid;
    gap: var(--sp-3);
    margin-block-end: var(--sp-5);
  }
  .collection header { padding-block: var(--sp-1); }
  h2 { margin: 0 0 var(--sp-2); font-family: var(--font-display); scroll-margin-block-start: calc(var(--header-h) + var(--sp-5)); }
  .collection p { margin: 0; overflow-wrap: anywhere; }
  .collection header p, .unavailable { color: var(--ink-2); }
  .artifact {
    border: 1px solid var(--line);
    border-radius: var(--r-lg);
    background: var(--surface);
    min-inline-size: 0;
  }
  .artifact > summary, .readout > summary {
    cursor: pointer;
    min-block-size: 44px;
    padding: var(--sp-3);
    line-height: 1.4;
    overflow-wrap: anywhere;
  }
  .artifact > summary > strong { display: block; margin-inline-start: var(--sp-4); }
  .genre { color: var(--ink-2); font-size: var(--text-sm); }
  .artifact > summary:focus-visible, .readout > summary:focus-visible, h2:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: -2px;
    border-radius: var(--r-md);
  }
  .artifact-inner, .readout-body { display: grid; gap: var(--sp-3); padding: 0 var(--sp-3) var(--sp-3); }
  .prompt { line-height: 1.5; }
  .readout {
    border: 1px solid var(--line);
    border-radius: var(--r-md);
    min-inline-size: 0;
  }
  .readout .name { font-size: var(--text-lg); overflow-wrap: anywhere; }
  .readout .date { font-weight: 650; }
  .credits { padding-top: var(--sp-3); border-top: 1px solid var(--line); font-size: var(--text-sm); color: var(--ink-2); }
  .credits p + p { margin-top: var(--sp-1); }
  .credit-links { display: flex; flex-wrap: wrap; column-gap: var(--sp-4); row-gap: var(--sp-1); }
  .credit-links a { color: var(--accent); text-decoration: underline; text-underline-offset: .15em; }
</style>
