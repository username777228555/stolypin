<script lang="ts">
  import { tick } from 'svelte';
  import { ArrowRight, Check, X, ZoomIn } from '@lucide/svelte';
  import { activateModal, onBackdrop } from '$lib/app/modal';
  import { kb } from '$lib/core/content/kb.svelte';
  import Button from '$lib/design/components/Button.svelte';
  import ZoomImage from '$lib/design/components/ZoomImage.svelte';
  import { MONUMENTS, MONUMENT_LETTERS, MONUMENT_ROUNDS, monumentPhotoCredit, type MonumentId } from './monuments-practice';

  type Photo = NonNullable<ReturnType<typeof monumentPhotoCredit>>;
  interface Picture { id: MonumentId; title: string; src: string; photo: Photo; alt: string }
  let step = $state(0);
  let chosen = $state<MonumentId | null>(null);
  let preview = $state<Picture | null>(null);
  let loaded = $state<Partial<Record<MonumentId, boolean>>>({});
  let failed = $state<Partial<Record<MonumentId, boolean>>>({});
  let correctCount = $state(0);
  let complete = $state(false);
  let result = $state<HTMLElement>();
  let heading = $state<HTMLHeadingElement>();
  const cards = $derived.by(() => {
    void kb.version;
    const cached = new Map<MonumentId, Picture>();
    for (const id of Object.keys(MONUMENTS) as MonumentId[]) {
      const entity = kb.get(id);
      if (entity?.kind !== 'culture' || entity.item.kind !== 'architecture' || entity.item.imageQuiz === false) continue;
      if (!entity.item.image?.startsWith('images/culture/')) continue;
      const src = kb.imageOf(entity);
      const photo = monumentPhotoCredit(entity.item.imageInfo);
      if (src && photo) cached.set(id, { id, title: entity.item.title, src, photo, alt: MONUMENTS[id].alt });
    }
    return cached;
  });
  const round = $derived(MONUMENT_ROUNDS[step]!);
  const current = $derived(MONUMENTS[round.target]);
  const correct = $derived(cards.get(round.target));
  const valid = $derived(round.order.every((id) => loaded[id] && !failed[id]));
  const broken = $derived(round.order.some((id) => failed[id]));

  function seen(img: HTMLImageElement, id: MonumentId) {
    const mark = () => { if (img.naturalWidth) loaded[id] = true; };
    if (img.complete) mark();
    img.addEventListener('load', mark);
    return { destroy: () => img.removeEventListener('load', mark) };
  }

  function closePreview() { preview = null; }
  function previewBack() {
    if (!preview) return false;
    closePreview();
    return true;
  }

  async function pick(id: MonumentId) {
    if (chosen || complete || !valid || !cards.has(id)) return;
    chosen = id;
    if (id === round.target) correctCount++;
    await tick();
    result?.focus({ preventScroll: true });
    result?.scrollIntoView({ block: 'nearest' });
  }

  async function next() {
    if (!chosen) return;
    if (step === MONUMENT_ROUNDS.length - 1) complete = true;
    else { step++; chosen = null; }
    await tick();
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: 'nearest' });
  }

  async function restart() {
    step = 0;
    chosen = null;
    correctCount = 0;
    complete = false;
    await tick();
    heading?.focus({ preventScroll: true });
  }
</script>

{#snippet credit(pic: Picture)}
  <span>Фото: {pic.photo.author} · </span>
  <a href={pic.photo.source} target="_blank" rel="noopener noreferrer" aria-label={'Оригинал фото: ' + pic.title}>оригинал</a>
  <span> · </span>
  <a href={pic.photo.licenseUrl} target="_blank" rel="noopener noreferrer">{pic.photo.license}</a>
  <span> · уменьшенная копия</span>
{/snippet}

<section class="monument-practice" aria-labelledby="monuments-question">
  {#if cards.size !== MONUMENT_LETTERS.length}
    <h2 id="monuments-question" tabindex="-1" bind:this={heading}>Четыре памятника</h2>
    <p>Для этого задания нужны все четыре изображения с подписями. Вернитесь к обычным заданиям и попробуйте позже.</p>
  {:else if complete}
    <h2 id="monuments-question" tabindex="-1" bind:this={heading}>Разбор завершён</h2>
    <p>Верных ответов: {correctCount} из {MONUMENT_ROUNDS.length}. В прогресс курса они не записываются.</p>
    <Button variant="secondary" onclick={restart}>Повторить</Button>
  {:else}
    <div class="monument-head">
      <span class="eyebrow">Архитектура XVIII века</span>
      <span class="muted num">{step + 1} из {MONUMENT_ROUNDS.length}</span>
    </div>
    <h2 id="monuments-question" tabindex="-1" bind:this={heading}>{current.question}</h2>
    <p class="muted">Выберите фото и назовите про себя видимую деталь, которая помогла.</p>
    <ul class="picture-grid" aria-label="Четыре изображения">
      {#each round.order as id, i (id)}
        {@const pic = cards.get(id)!}
        {@const letter = MONUMENT_LETTERS[i]!}
        <li class="picture-option" class:right={chosen !== null && id === round.target} class:wrong={chosen === id && id !== round.target}>
          <button type="button" class="inspect" aria-label={'Увеличить изображение ' + letter} aria-describedby={'monument-view-' + i} onclick={() => (preview = pic)}>
            <img src={pic.src} alt={pic.alt} use:seen={id} onerror={() => { failed[id] = true; }} decoding="async" />
            <span class="magnifier" aria-hidden="true"><ZoomIn size={16} /></span>
          </button>
          <span id={'monument-view-' + i} class="screen-reader-text">{pic.alt}</span>
          <button type="button" class="pick" aria-describedby={'monument-view-' + i} disabled={!valid || chosen !== null} onclick={() => pick(id)}>
            {#if chosen && id === round.target}<Check size={15} /> Верно · {letter}
            {:else if chosen === id}<X size={15} /> Ваш выбор · {letter}
            {:else if chosen}Фото {letter}
            {:else}Выбрать {letter}{/if}
          </button>
        </li>
      {/each}
    </ul>
    {#if broken}<p role="status">Одно из изображений не загрузилось. Для сравнения нужны все четыре.</p>{/if}
    {#if chosen && correct}
      <section class="explanation" tabindex="-1" bind:this={result} aria-label="Разбор ответа">
        <p class="eyebrow">{chosen === round.target ? 'Верно' : 'Правильный ответ'}</p>
        <h3>{correct.title}</h3>
        <p>Проект: {current.architect}.</p>
        <p>{current.evidence}</p>
        <p class="muted">{current.limit}</p>
        <p class="photo-credit"><a href={current.source} target="_blank" rel="noopener noreferrer">{current.sourceName}: об авторстве</a></p>
        <details>
          <summary>Источники и лицензии фотографий</summary>
          <ul class="photo-sources">
            {#each round.order as id (id)}
              {@const pic = cards.get(id)!}
              <li><b>{pic.title}</b><span>{@render credit(pic)}</span></li>
            {/each}
          </ul>
        </details>
        <Button full iconRight={ArrowRight} onclick={next}>{step + 1 === MONUMENT_ROUNDS.length ? 'Итоги' : 'Дальше'}</Button>
      </section>
    {/if}
  {/if}
</section>

{#if preview}
  <dialog class="monument-preview" aria-label="Увеличенное изображение" use:activateModal={{ initial: '.close-preview', back: previewBack }}
    oncancel={(event) => { event.preventDefault(); closePreview(); }} onpointerdown={(event) => onBackdrop(event, closePreview)}>
    <button class="close-preview" type="button" aria-label="Закрыть изображение" onclick={closePreview}><X size={20} /></button>
    <ZoomImage src={preview.src} alt={preview.alt} height="min(72dvh, 680px)" />
  </dialog>
{/if}

<style>
  .monument-practice, .explanation { display: flex; flex-direction: column; gap: var(--sp-3); min-width: 0; }
  .monument-practice h2, .explanation h3, .monument-practice p { margin: 0; }
  .monument-practice h2 { font-size: var(--text-lg); }
  .monument-head { display: flex; justify-content: space-between; gap: var(--sp-2); }
  .picture-grid { list-style: none; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--sp-2); margin: 0; padding: 0; }
  .picture-option { min-width: 0; overflow: hidden; border: 1px solid var(--line); background: var(--surface); border-radius: var(--r-md); }
  .picture-option.right { border-color: var(--success); }
  .picture-option.wrong { border-color: var(--danger); }
  .inspect { position: relative; width: 100%; padding: 0; border: 0; background: var(--surface-3); cursor: zoom-in; display: block; }
  .inspect img { display: block; width: 100%; height: clamp(110px, 30vw, 260px); object-fit: contain; }
  .magnifier { position: absolute; top: 4px; right: 4px; display: grid; place-items: center; width: 28px; height: 28px; border-radius: 50%; background: var(--surface); color: var(--ink); }
  .pick { display: flex; width: 100%; min-height: 44px; align-items: center; justify-content: center; flex-wrap: wrap; gap: 4px; padding: 4px; border: 0; background: var(--surface); color: var(--ink); font: inherit; font-size: var(--text-xs); font-weight: 650; cursor: pointer; }
  .pick:disabled { cursor: default; }
  .picture-option button:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
  .screen-reader-text { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0; }
  .explanation { border: 1px solid var(--line-strong); border-radius: var(--r-md); background: var(--surface); padding: var(--sp-3); scroll-margin-block: calc(var(--header-h) + var(--sp-3)); }
  .photo-credit, .photo-sources { font-size: var(--text-xs); overflow-wrap: anywhere; }
  .photo-sources { display: grid; gap: var(--sp-2); padding-inline-start: var(--sp-4); }
  .photo-sources li > span { display: block; }
  a { color: var(--accent); text-decoration: underline; }
  summary { cursor: pointer; color: var(--ink-2); }
  .monument-preview { width: min(calc(100vw - 20px), 780px); max-width: calc(100vw - 20px); padding: 6px; border: 1px solid var(--line); border-radius: var(--r-md); background: var(--surface); color: var(--ink); }
  .monument-preview::backdrop { background: rgb(0 0 0 / 75%); }
  .close-preview { position: relative; display: grid; place-items: center; margin: 0 0 4px auto; width: 44px; height: 44px; background: var(--surface-2); color: var(--ink); border: 1px solid var(--line); border-radius: 50%; cursor: pointer; }
</style>
