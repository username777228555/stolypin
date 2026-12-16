<script lang="ts">
  import { ArrowRight, BookOpen, Library } from '@lucide/svelte';
  import type { LessonItem } from '$lib/core/content/schema';
  import type { BookMeta } from '$lib/core/db';
  import { matchShelfBook, type LessonReadingItem } from './lesson-reading';

  interface Props {
    literature: LessonItem['literature'];
    reading: LessonReadingItem[];
    shelfBooks: BookMeta[];
    onopen: (href: string) => void;
  }
  let { literature, reading, shelfBooks, onopen }: Props = $props();
  const uid = $props.id();
</script>

<div class="reading-materials">
  {#if literature?.length}
    <section aria-labelledby={uid + '-citations'}>
      <h3 id={uid + '-citations'}>Литература для эссе</h3>
      <p class="hint">Работы, на которые можно сослаться в эссе.</p>
      <ol class="citations">
        {#each literature as work (work.who + work.work)}
          {@const onShelf = matchShelfBook(work, shelfBooks)}
          <li>
            <p><strong>{work.who}</strong> «{work.work}»{#if work.year}{'\u00a0'}({work.year}){/if}</p>
            {#if work.note}<p class="hint">{work.note}</p>{/if}
            {#if onShelf}
              <button type="button" class="reading-action" onclick={() => onopen('/read/' + onShelf.id)}>
                <BookOpen size={15} aria-hidden="true" />
                <span>Читать в Библиотеке</span>
                <span class="sr-only">: {work.work}</span>
              </button>
            {/if}
          </li>
        {/each}
      </ol>
    </section>
  {/if}

  {#if reading.length}
    <section aria-labelledby={uid + '-suggestions'}>
      <h3 id={uid + '-suggestions'}>Что почитать по теме</h3>
      <p class="hint">Книги и главы для углубления. Книги с вашей полки можно открыть отсюда.</p>
      <ul class="suggestions">
        {#each reading as book (book.who + book.work)}
          <li>
            <p><strong>{#if book.who}{book.who} · {/if}«{book.work}»</strong></p>
            {#if book.chapters}<p class="chapters">{book.chapters}</p>{/if}
            <p class="hint">{book.why}</p>
            {#if book.bookId}
              <button type="button" class="reading-action" onclick={() => onopen('/read/' + book.bookId)}>
                <BookOpen size={15} aria-hidden="true" />
                <span>Читать{#if book.bookProgress && book.bookProgress > 0.01} · {Math.round(book.bookProgress * 100)}%{/if}</span>
                <span class="sr-only">: {book.work}</span>
              </button>
            {/if}
          </li>
        {/each}
      </ul>
      <div class="library-actions">
        <button type="button" class="reading-action" onclick={() => onopen('/library')}>
          <Library size={15} aria-hidden="true" /> Открыть Библиотеку
        </button>
        <button type="button" class="reading-action" onclick={() => onopen('/reading')}>
          <ArrowRight size={15} aria-hidden="true" /> Весь список книг
        </button>
      </div>
    </section>
  {/if}
</div>

<style>
  .reading-materials {
    --book-body: calc(var(--text-md) * var(--lesson-scale, 1));
    --book-note: calc(var(--text-sm) * var(--lesson-scale, 1));
    display: grid;
    gap: var(--sp-5);
    overflow-wrap: anywhere;
  }
  section > h3 { font-size: var(--text-lg); }
  .hint { margin-top: var(--sp-1); color: var(--ink-2); font-size: var(--book-note); line-height: 1.42; }
  .citations, .suggestions { display: grid; gap: var(--sp-2); margin: var(--sp-3) 0 0; }
  .citations { padding-inline-start: 1.5em; }
  .citations > li { padding: var(--sp-2) 0; border-top: 1px solid var(--line); }
  .citations > li::marker { color: var(--ink-2); }
  .suggestions { list-style: none; padding: 0; }
  .suggestions > li {
    padding: var(--sp-3);
    background: var(--surface-2);
    border: 1px solid var(--line);
    border-radius: var(--r-md);
  }
  li p:first-child { font-size: var(--book-body); line-height: 1.4; }
  .chapters { margin-top: var(--sp-1); color: var(--ink-2); font-size: var(--book-note); font-weight: 650; }
  .reading-action {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-2);
    min-height: 44px;
    max-width: 100%;
    padding: var(--sp-1) var(--sp-2);
    border-radius: var(--r-sm);
    border: 1px solid var(--line);
    background: var(--surface);
    color: var(--accent);
    font-size: var(--text-sm);
    font-weight: 650;
    line-height: 1.25;
    text-align: left;
    cursor: pointer;
  }
  .reading-action:hover { background: var(--accent-soft); }
  .reading-action :global(svg) { flex: none; }
  li .reading-action { margin-top: var(--sp-2); }
  .library-actions { display: flex; flex-wrap: wrap; gap: var(--sp-2); margin-top: var(--sp-3); }
</style>
