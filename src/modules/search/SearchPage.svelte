<script lang="ts">
  import { onMount } from 'svelte';
  import { Search, Clock, X, BookOpen, ChevronRight } from '@lucide/svelte';
  import PageHeader from '$lib/design/components/PageHeader.svelte';
  import TextField from '$lib/design/components/TextField.svelte';
  import Card from '$lib/design/components/Card.svelte';
  import EmptyState from '$lib/design/components/EmptyState.svelte';
  import EntityRow from '$lib/components/EntityRow.svelte';
  import { kb } from '$lib/core/content/kb.svelte';
  import { search, type SearchDoc } from '$lib/core/search';
  import { navigate, router } from '$lib/core/router.svelte';
  import { settings } from '$lib/core/settings.svelte';
  import { ui } from '$lib/core/ui.svelte';

  type SearchVisit = { query: string; selected?: string };
  const RECENT_KEY = 'stolypin-recent';
  const saved: SearchVisit | undefined = history.state?.searchVisit;
  const initialQuery = saved?.query ?? router.query.get('q') ?? '';
  const returning = router.direction === 'back';
  const fresh = !returning && !saved && !initialQuery;
  let q = $state(initialQuery);
  let field = $state<HTMLInputElement | HTMLTextAreaElement | null>(null);
  let page = $state<HTMLDivElement>();
  let recent = $state(readRecent());
  const results = $derived(q.trim().length >= 2 ? search(q) : []);
  const showStatus = $derived(q.trim().length === 1 || results.length > 0);
  const status = $derived.by(() => {
    const length = q.trim().length;
    if (length === 0) return '';
    if (length === 1) return 'Введите ещё один символ.';
    return results.length ? `Показано: ${results.length}` : 'Ничего не нашлось.';
  });
  const groups = $derived.by(() => {
    const order: SearchDoc['kind'][] = ['lesson', 'person', 'event', 'culture', 'term', 'source'];
    const names: Record<string, string> = { lesson: 'Уроки курса', person: 'Персоналии', event: 'События', culture: 'Культура', term: 'Термины', source: 'Источники' };
    return order.map((k) => ({ k, name: names[k]!, items: results.filter((r) => r.kind === k) })).filter((g) => g.items.length);
  });

  function readRecent(): string[] {
    try {
      const value: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
      return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string').slice(0, 8) : [];
    } catch {
      return [];
    }
  }

  function recordRecent(value: string) {
    if (value.length < 3) return;
    recent = [value, ...recent.filter((r) => r !== value)].slice(0, 8);
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(recent)); } catch { /* private mode */ }
  }

  function clearRecent() {
    recent = [];
    try { localStorage.removeItem(RECENT_KEY); } catch { /* private mode */ }
  }

  // This entry belongs to just one visit. Don't push history for keystrokes or
  // put typed queries in the URL. Save synchronously before opening a result.
  function remember(selected?: string) {
    const searchVisit: SearchVisit = { query: q, selected };
    try { history.replaceState({ ...history.state, searchVisit }, ''); } catch { /* browser rate limit */ }
  }

  function changeQuery(value: string) {
    q = value;
    remember();
  }

  function clearQuery() {
    changeQuery('');
    field?.focus();
  }

  function chooseResult(id: string) {
    remember(id);
    recordRecent(q.trim());
    field?.blur();
  }

  function resultElement(id?: string) {
    const selector = id === undefined ? '[data-search-result]' : `[data-search-result="${CSS.escape(id)}"]`;
    const item = page?.querySelector<HTMLElement>(selector);
    return item?.matches('a') ? item : item?.querySelector<HTMLButtonElement>('button');
  }

  function submit(e: SubmitEvent) {
    e.preventDefault();
    const first = resultElement();
    if (!first) return;
    first.focus({ preventScroll: true });
    first.scrollIntoView({ block: 'nearest' });
  }

  onMount(() => {
    if (returning && saved?.selected) resultElement(saved.selected)?.focus({ preventScroll: true });
  });

  $effect(() => {
    const fieldToFocus = field;
    if (!fresh || !fieldToFocus || !settings.onboarded || ui.tour) return;
    const timer = setTimeout(() => {
      if (document.activeElement === document.body) fieldToFocus.focus({ preventScroll: true });
    }, 250);
    return () => clearTimeout(timer);
  });

  $effect(() => {
    const value = q.trim();
    if (value.length < 3) return;
    const timer = setTimeout(() => recordRecent(value), 1500);
    return () => clearTimeout(timer);
  });
</script>

<div class="page search-page" bind:this={page}>
  <PageHeader title="Поиск" back="/" />
  <form class="search-form" class:has-query={q.length > 0} role="search" aria-label="Поиск по приложению" onsubmit={submit}>
    <TextField
      bind:value={() => q, changeQuery}
      bind:el={field}
      label="Поисковый запрос"
      placeholder="Урок, событие, человек, термин…"
      icon={Search}
      type="search"
      inputmode="search"
    />
    {#if q.length}
      <button type="button" class="erase" aria-label="Очистить запрос" title="Очистить запрос" onclick={clearQuery}>
        <X size={18} />
      </button>
    {/if}
  </form>
  <p class="muted result-note" class:sr-only={!showStatus} role="status" aria-atomic="true">{status}</p>

  {#if !q.trim()}
    {#if recent.length}
      <div class="recent">
        <span class="eyebrow">Недавнее</span>
        <div class="row wrap">
          {#each recent as r (r)}
            <button class="rq" onclick={() => changeQuery(r)}><Clock size={14} />{r}</button>
          {/each}
          <button class="rq clear" aria-label="Очистить недавние запросы" onclick={clearRecent}><X size={14} />очистить</button>
        </div>
      </div>
    {/if}
    <p class="muted tip">Поиск ищет по урокам курса и всей базе знаний, понимает русские словоформы: «денежные реформы», «реформы Петра», «Смута».</p>
  {:else if groups.length}
    {#each groups as g (g.k)}
      <section class="grp">
        <h2 class="eyebrow">{g.name} · {g.items.length}</h2>
        <Card padding="sm">
          {#if g.k === 'lesson'}
            {#each g.items as r (r.id)}
              {@const period = r.period ? kb.periodById.get(r.period) : undefined}
              <a
                class="lesson-row"
                href="#/lesson/{r.id}"
                data-search-result={r.id}
                style:--c={period?.color ?? 'var(--accent)'}
                onclick={() => chooseResult(r.id)}
              >
                <span class="l-ico"><BookOpen size={17} /></span>
                <span class="grow l-txt">
                  <strong>{r.title}</strong>
                  {#if r.sub}<small class="muted">{r.sub}</small>{/if}
                </span>
                <ChevronRight size={16} class="chev" />
              </a>
            {/each}
          {:else}
            {#each g.items as r (r.id)}
              {@const e = kb.get(r.id)}
              {#if e}
                <div data-search-result={r.id}>
                  <EntityRow entity={e} compact onclick={() => {
                    chooseResult(r.id);
                    navigate(`/entity/${r.id}`);
                  }} />
                </div>
              {/if}
            {/each}
          {/if}
        </Card>
      </section>
    {/each}
  {:else if q.trim().length >= 2}
    <EmptyState icon={Search} title="Ничего не нашлось" text="Попробуйте другое слово или проверьте написание." />
  {/if}
</div>

<style>
  .search-page { --search-top: calc(var(--safe-top) + var(--header-h) + var(--sp-4) + var(--winter-top-pad, 0px)); }
  .search-form {
    position: sticky;
    top: var(--search-top);
    z-index: 8;
    margin-inline: calc(-1 * var(--page-x));
    padding: var(--sp-3) var(--page-x);
    background: var(--bg);
  }
  .search-form.has-query :global(input) { padding-inline-end: 48px; }
  .search-form :global(input::-webkit-search-cancel-button) { display: none; }
  .erase {
    position: absolute;
    right: calc(var(--page-x) + var(--sp-1));
    bottom: calc(var(--sp-3) + var(--sp-1));
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border: 0;
    border-radius: var(--r-full);
    background: transparent;
    color: var(--ink-2);
    cursor: pointer;
  }
  .erase:hover { background: var(--surface-2); }
  [data-search-result], [data-search-result] :global(button) {
    scroll-margin-top: calc(var(--search-top) + 115px);
    scroll-margin-bottom: calc(var(--tabbar-h) + var(--safe-bottom) + var(--sp-3));
  }
  .result-note { margin-top: var(--sp-2); font-size: var(--text-sm); }
  .result-note + .grp { margin-top: var(--sp-3); }
  @media (max-height: 500px) { .search-form { position: relative; top: auto; } }
  .recent { margin-top: var(--sp-5); display: flex; flex-direction: column; gap: var(--sp-2); }
  .rq { display: inline-flex; align-items: center; gap: 6px; padding: 8px 12px; border-radius: var(--r-full); border: 1px solid var(--line); background: var(--surface); font-size: var(--text-sm); cursor: pointer; color: var(--ink-2); }
  .rq.clear { color: var(--ink-3); border-style: dashed; }
  .tip { margin-top: var(--sp-5); font-size: var(--text-sm); }
  .grp { margin-top: var(--sp-5); display: flex; flex-direction: column; gap: var(--sp-2); }
  .lesson-row { display: flex; align-items: center; gap: var(--sp-3); padding: 10px 8px; border-radius: var(--r-sm); text-decoration: none; color: var(--ink); transition: background var(--dur-1); }
  .lesson-row:hover { background: var(--surface-2); }
  .l-ico { width: 34px; height: 34px; flex: none; border-radius: 10px; display: grid; place-items: center; background: color-mix(in srgb, var(--c) 14%, transparent); color: var(--c); }
  .l-txt { display: flex; flex-direction: column; gap: 2px; min-width: 0; font-size: var(--text-sm); }
  .l-txt strong { line-height: 1.3; }
  .l-txt small { font-size: var(--text-xs); }
  .lesson-row :global(.chev) { flex: none; color: var(--ink-3); }
</style>
