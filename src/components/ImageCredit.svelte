<script lang="ts">
  /**
   * Caption under a picture: author · «title» · date and a short description. Data: `imageInfo` of an event /
   * person / culture item (see ImageInfoSchema). The licence is kept in the data but not shown.
   * `shown` — what the screen already prints next to the picture (its title, the author): those parts are
   * not repeated, so a painting does not read «Бурлаки на Волге» twice.
   *   <ImageCredit info={kb.imageInfoOf(e)} shown={[e.item.title]} />
   */
  import { Palette } from '@lucide/svelte';
  import type { ImageInfo } from '$lib/core/content/schema';

  let { info, compact = false, light = false, shown = [] }: { info?: ImageInfo; compact?: boolean; light?: boolean; shown?: (string | undefined)[] } = $props();
  // Only Russian credits are shown (Latin-script names from Commons are dropped by scripts/media).
  const ru = (s?: string) => (s && /[А-Яа-яЁё]/.test(s) && !/[A-Za-z]/.test(s) ? s : '');
  const norm = (s?: string) => (s ?? '').toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]+/g, ' ').trim();
  const isJunkMeta = (s: string) =>
    /(дата загрузки|дата первоначальной|в соответствии с|давно закрылось|компьютерная обработка|автор фото|собственная работа|^снято:|^изображение:|^[a-z]{2}:|…$|\.\.\.$)/i.test(s);
  // Already on screen: equal, or one contains the other («Репин» in «Илья Репин»).
  const repeated = (s: string) => {
    const n = norm(s);
    return !!n && shown.some((x) => {
      const m = norm(x);
      return !!m && (m === n || m.includes(n) || n.includes(m));
    });
  };
  const title = $derived.by(() => {
    const raw = info?.title?.replace(/^[«"“]+|[»"”]+$/g, '').trim() ?? '';
    const t = ru(raw);
    return t && !isJunkMeta(t) && !repeated(t) ? t : '';
  });
  const author = $derived.by(() => {
    const raw = info?.author?.trim() ?? '';
    const a = ru(raw);
    if (!a || isJunkMeta(a) || /^неизвестн/i.test(a)) return '';
    return !repeated(a) ? a : '';
  });
  const date = $derived.by(() => {
    const raw = info?.date?.trim() ?? '';
    if (!raw || isJunkMeta(raw) || /^\d{4}-\d{2}/.test(raw) || raw.length > 24) return '';
    return raw;
  });
  const about = $derived.by(() => {
    const raw = info?.about?.trim() ?? '';
    if (!raw || isJunkMeta(raw) || repeated(raw) || norm(raw) === norm(info?.title)) return '';
    return raw;
  });
</script>

{#if info && (author || title || about)}
  <div class="credit" class:compact class:light>
    {#if author || title}
      <span class="line">
        <Palette size={13} />
        <span>
          {#if author}<b>{author}</b>{/if}{#if title}{author ? ' · ' : ''}«{title}»{/if}{#if date}{' · '}<span class="num">{date}</span>{/if}
        </span>
      </span>
    {/if}
    {#if about && !compact}<span class="about">{about}</span>{/if}
  </div>
{/if}

<style>
  .credit { display: flex; flex-direction: column; gap: 3px; font-size: var(--text-xs); color: var(--ink-3); line-height: 1.4; }
  .line { display: flex; gap: 6px; align-items: flex-start; }
  .line :global(svg) { flex: 0 0 auto; margin-top: 2px; color: var(--gold); }
  b { color: var(--ink-2); font-weight: 650; }
  .about { color: var(--ink-2); }
  .compact .line { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .light { color: rgba(243, 234, 219, 0.72); }
  .light b, .light .about { color: #f3eadb; }
</style>
