<script lang="ts">
  import type { BookMeta } from '$lib/core/db';
  import { hashString } from '$lib/core/utils/random';

  let { book, size = 'md' }: { book: BookMeta; size?: 'sm' | 'md' } = $props();

  let url = $state<string | null>(null);
  $effect(() => {
    const cover = book.cover;
    const source = cover ? URL.createObjectURL(cover) : null;
    url = source;
    return () => { if (source) URL.revokeObjectURL(source); };
  });

  // Cloth colors are book identities, not theme colors: a title keeps its color across themes.
  const PALETTE = ['#7c1d2b', '#1d6b57', '#2b4f8c', '#8f6414', '#7a3d6b', '#4f6b3a', '#56627a', '#9c5b2e'];
  const color = $derived(PALETTE[hashString(book.title) % PALETTE.length]);
</script>

<div class="cover {size}" class:generated={!url} class:longTitle={book.title.length > 24} style:--c={color} aria-hidden="true">
  {#if url}
    <img src={url} alt="" />
  {:else}
    <!-- Decorative stamped binding. Regular DOM text stays legible at bookshelf sizes. -->
    <svg class="binding" viewBox="0 0 120 180" fill="none" aria-hidden="true">
      <path d="M0 0h8v180H0" fill="#201611" opacity=".24" />
      <path d="M8 0v180" stroke="#f8dfa7" stroke-opacity=".23" />
      <g stroke="currentColor">
        <path d="M20 9h86a7 7 0 0 0 7 7v148a7 7 0 0 0-7 7H20a7 7 0 0 0-7-7V16a7 7 0 0 0 7-7Z" stroke-width="1.25" />
        <path d="M22 13h82a9 9 0 0 0 5 5v144a9 9 0 0 0-5 5H22a9 9 0 0 0-5-5V18a9 9 0 0 0 5-5Z" stroke-width=".66" opacity=".67" />
        <path d="M28 42h15m40 0h15M28 133h25m20 0h25" stroke-opacity=".7" />
        <circle cx="63" cy="40" r="13" stroke-width="1.1" />
        <path d="M63 37q-4-3-8-2v9q4-1 8 2 4-3 8-2v-9q-4-1-8 2v9"
          stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" />
      </g>
      <path d="m63 129 4 4-4 4-4-4z" fill="currentColor" />
    </svg>
    <div class="gen">
      <strong class="clamp-3">{book.title}</strong>
      {#if book.author}<small class="clamp-2">{book.author}</small>{/if}
    </div>
  {/if}
  <span class="fmt">{book.format.toUpperCase()}</span>
</div>

<style>
  .cover { position: relative; aspect-ratio: 2 / 3; border-radius: 6px 12px 12px 6px; overflow: hidden; background: var(--c); box-shadow: inset 4px 0 0 rgba(0, 0, 0, 0.18), 0 8px 20px rgba(40, 25, 10, 0.25); }
  img { width: 100%; height: 100%; object-fit: cover; }
  .generated { container-type: inline-size; background: color-mix(in srgb, var(--c) 76%, #35291f); box-shadow: var(--shadow-2); }
  .binding { position: absolute; inset: 0; width: 100%; height: 100%; color: #e2bf78; }
  .gen {
    position: absolute;
    inset: 30% 10.5% 29% 15.5%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    text-align: center;
    overflow-wrap: anywhere;
    hyphens: auto;
    color: #fff3d3;
  }
  .gen strong, .gen small { flex: 0 0 auto; max-width: 100%; }
  .gen strong {
    font-family: var(--font-display);
    font-size: 15px;
    font-size: clamp(13px, 10.1cqi, 19px);
    line-height: 1.13;
  }
  .longTitle .gen strong {
    font-size: 14px;
    font-size: clamp(12px, 8.4cqi, 18px);
  }
  .sm .gen strong { font-size: 12px; }
  .gen small {
    color: #f3dbac;
    font-size: 11px;
    font-size: clamp(10px, 6.7cqi, 13px);
    line-height: 1.2;
  }
  .fmt { position: absolute; right: 6px; bottom: 6px; font-size: 9px; font-weight: 800; letter-spacing: 0.08em; padding: 2px 6px; border-radius: 6px; background: rgba(0, 0, 0, 0.45); color: #fff; }
  .generated .fmt {
    right: auto;
    bottom: 11%;
    left: 52.5%;
    transform: translateX(-50%);
    background: #e8c585;
    color: #342118;
    border-radius: 3px;
  }
</style>
