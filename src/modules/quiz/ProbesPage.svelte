<script lang="ts">
  /**
   * «Пробники» — olympiad mock papers (Высшая проба, «Изумруд», ВсОШ…) kept in the app's repository,
   * folder `olympiads/` (built by `pnpm olympiads`). Downloaded by button and installed as packs; their tests
   * are listed here and in «Тесты из материалов». Same GitHub source and token as the library downloads.
   * On top — «Олимпиадный вариант»: a paper assembled from the packs' quizzes (quiz/sources.ts, src=variant).
   * Past results (db.results) are shown next to each paper and as the trend of the last variants: the honest
   * «готовность», not experience points.
   */
  import { onMount } from 'svelte';
  import { CloudDownload, RefreshCw, Check, ScrollText, Timer } from '@lucide/svelte';
  import PageHeader from '$lib/design/components/PageHeader.svelte';
  import IconButton from '$lib/design/components/IconButton.svelte';
  import Button from '$lib/design/components/Button.svelte';
  import Card from '$lib/design/components/Card.svelte';
  import ProgressBar from '$lib/design/components/ProgressBar.svelte';
  import EmptyState from '$lib/design/components/EmptyState.svelte';
  import Chip from '$lib/design/components/Chip.svelte';
  import { navigate } from '$lib/core/router.svelte';
  import { kb } from '$lib/core/content/kb.svelte';
  import { installPackBundle } from '$lib/core/content/packimport';
  import { toast } from '$lib/core/ui.svelte';
  import { pluralN, WORDS } from '$lib/core/utils/format';
  import { db, type ResultRow } from '$lib/core/db';
  import { downloadRemote, listRemote, loadSource, type GithubSource, type RemoteFile } from '$lib/modules/library/github';
  import { countdown, organizerPaperTiming, paperCounts, paperMode, questionSetId, randomVariantSeed, variantPlan, type PaperTiming } from './paper-timing';

  const FOLDER = 'olympiads';
  let periods = $state<string[]>([]);
  const toggle = (id: string) => (periods = periods.includes(id) ? periods.filter((x) => x !== id) : [...periods, id]);
  const seed = randomVariantSeed();
  const plan = $derived.by(() => { void kb.version; return variantPlan(kb.quizzes, periods, seed); });
  const variantRef = $derived(`variant:${periods.length ? periods.join(',') : 'all'}`);
  function variant(exam: boolean) {
    if (!plan.questions.length) return;
    const p = new URLSearchParams({ src: 'variant', exam: exam ? '1' : '0', seed: String(seed), stamp: plan.stamp });
    if (periods.length) p.set('periods', periods.join(','));
    navigate(`/quiz/run?${p}`);
  }
  function startPaper(id: string, stamp: string, exam: boolean) {
    const p = new URLSearchParams({ src: 'pack', id, exam: exam ? '1' : '0', stamp });
    navigate(`/quiz/run?${p}`);
  }
  const shortLabel = (n: number) => pluralN(n, ['короткое задание', 'коротких задания', 'коротких заданий']);
  const openLabel = (n: number) => pluralN(n, ['задание', 'задания', 'заданий']) + ' с развёрнутым ответом';
  let source = $state<GithubSource | null>(null);
  let files = $state<RemoteFile[]>([]);
  let loading = $state(false);
  let error = $state('');
  let progress = $state<Record<string, number>>({});

  const packId = (f: RemoteFile) => f.name.replace(/\.stolypin\.json$/i, '');
  const installed = $derived.by(() => {
    void kb.version;
    return new Set(kb.packs.filter((p) => p.source !== 'builtin').map((p) => p.manifest.id));
  });
  /** Installed probe packs (also the ones whose file is no longer in the repository) with their tests. */
  const probes = $derived.by(() => {
    void kb.version;
    const ids = new Set([...files.map(packId), ...kb.packs.filter((p) => p.manifest.id.startsWith('olymp-')).map((p) => p.manifest.id)]);
    return kb.packs
      .filter((p) => ids.has(p.manifest.id) && installed.has(p.manifest.id))
      .map((p) => ({ pack: p.manifest, quizzes: kb.quizzes.filter((q) => q.pack === p.manifest.id) }));
  });
  const remote = $derived(files.filter((f) => !installed.has(packId(f))));

  async function load() {
    if (!source) return;
    loading = true;
    error = '';
    try {
      files = (await listRemote({ ...source, folder: FOLDER })).filter((f) => f.kind === 'pack' && f.from.type === 'file');
    } catch (e) {
      error = (e as Error).message;
    } finally {
      loading = false;
    }
  }
  /** Attempts per quiz ref, oldest first. */
  let results = $state<Map<string, ResultRow[]>>(new Map());
  const pct = (r: ResultRow) => Math.round((r.score / Math.max(1, r.total)) * 100);
  const currentAttempts = $derived(results.get(variantRef) ?? []);
  const timedVariants = $derived(currentAttempts
    .filter((r) => paperMode(r.meta) === 'timed' && r.total === plan.questions.length && r.meta?.timeLimitMs === plan.timing.limitMs)
    .slice(-8));
  const untimedVariants = $derived(currentAttempts.filter((r) => paperMode(r.meta) === 'untimed'));
  const legacyVariants = $derived(currentAttempts.filter((r) => paperMode(r.meta) === 'legacy'));
  const attempts = (id: string) => results.get(`pack:${id}`) ?? [];

  onMount(async () => {
    const rows = await db.results.where('kind').equals('quiz').filter((r) => r.ref.startsWith('variant:') || r.ref.startsWith('pack:olymp')).toArray();
    const m = new Map<string, ResultRow[]>();
    for (const r of rows.sort((a, b) => a.ts - b.ts)) m.set(r.ref, [...(m.get(r.ref) ?? []), r]);
    results = m;
    source = await loadSource();
    await load();
  });

  async function get(f: RemoteFile) {
    if (!source || progress[f.key] !== undefined) return;
    progress = { ...progress, [f.key]: 0 };
    try {
      const file = await downloadRemote(source, f, (x) => (progress = { ...progress, [f.key]: x }));
      const { title } = await installPackBundle(JSON.parse(await file.text()));
      toast(`«${title}» добавлен`, 'success');
    } catch (e) {
      toast(`«${f.name}»: ${(e as Error).message}`, 'error', 6000);
    } finally {
      const { [f.key]: _, ...rest } = progress;
      progress = rest;
    }
  }
</script>

{#snippet time(t: PaperTiming)}
  <p class="paper-time">
    <strong class="num">{countdown(t.limitMs)}</strong> · {t.basis === 'organizer' ? 'лимит организатора' : 'оценка приложения'}
  </p>
  {#if t.original}
    <p class="muted small">
      {#if !t.original.complete}В оригинале {countdown(t.original.minutes * 60_000)}; здесь перенесена только часть. {/if}
      <a href={t.original.sourceUrl} target="_blank" rel="noopener noreferrer">{t.original.sourceLabel}</a>
    </p>
  {/if}
{/snippet}

<div class="page">
  <PageHeader title="Пробники" eyebrow="Олимпиадные задания" back="/quiz">
    {#snippet actions()}<IconButton icon={RefreshCw} label="Обновить список" onclick={load} />{/snippet}
  </PageHeader>

  <Card tone="gold" padding="lg">
    <div class="stack variant">
      <strong class="display">Олимпиадный вариант</strong>
      <p class="secondary small">Выберите эпохи или оставьте все. Состав и время рассчитаны по доступным материалам.</p>
      <div class="chips">
        {#each kb.periods as p (p.id)}
          <Chip size="sm" color={p.color} selected={periods.includes(p.id)} onclick={() => toggle(p.id)}>{p.short}</Chip>
        {/each}
      </div>
      <div class="stack paper-preview" aria-live="polite">
        {#if plan.questions.length}
          <p>{shortLabel(plan.short)} · {openLabel(plan.open)}</p>
          {@render time(plan.timing)}
          <p class="muted small">45 секунд на короткое, 5 минут на развёрнутое. Сворачивание не остановит таймер.</p>
        {:else}
          <p>Заданий для этих эпох нет. Выберите другие.</p>
        {/if}
      </div>
      <div class="start-options">
        <Button full icon={Timer} disabled={!plan.questions.length} onclick={() => variant(true)}>Начать с таймером</Button>
        <Button full variant="secondary" disabled={!plan.questions.length} onclick={() => variant(false)}>Без таймера</Button>
      </div>
      {#if timedVariants.length}
        <div class="trend" aria-label="Последние варианты с таймером">
          {#each timedVariants as r (r.id)}
            <span class="col" title="{new Date(r.ts).toLocaleDateString('ru-RU')}: {r.score} из {r.total}"><i style:height="{Math.max(6, pct(r))}%"></i><small class="num">{pct(r)}</small></span>
          {/each}
        </div>
        <p class="muted small">Доля ответов без ошибок при том же лимите и объёме. Наборы заданий могут отличаться.</p>
      {/if}
      {#if untimedVariants.length || legacyVariants.length}
        <p class="muted small">Вне графика: {untimedVariants.length} без таймера, {legacyVariants.length} без сведений о режиме.</p>
      {/if}
    </div>
  </Card>

  {#each probes as p (p.pack.id)}
    <section class="section">
      <div class="section-title"><h2>{p.pack.title}</h2></div>
      {#if p.pack.description}<p class="muted small">{p.pack.description}</p>{/if}
      <div class="stack">
        {#each p.quizzes as q (q.id)}
          {@const timing = organizerPaperTiming(q, p.pack.version)}
          {@const stamp = questionSetId(q.questions)}
          {@const counts = paperCounts(q.questions)}
          {@const tries = attempts(q.id)}
          {@const comparable = tries.filter((r) => r.meta?.questionSet === stamp && r.total === q.questions.length)}
          {@const timed = comparable.filter((r) => paperMode(r.meta) === 'timed' && r.meta?.timeLimitMs === timing.limitMs)}
          {@const untimed = comparable.filter((r) => paperMode(r.meta) === 'untimed')}
          <Card padding="md">
            <div class="stack paper-preview">
              <div class="row q"><ScrollText size={18} class="acc" /><strong class="grow">{q.title}</strong></div>
              <p class="muted small">{shortLabel(counts.short)} · {openLabel(counts.open)}</p>
              {@render time(timing)}
              {#if timed.length || untimed.length}
                <p class="muted small">
                  {#if timed.length}С таймером: {pct(timed.at(-1)!)}% без ошибок. {/if}
                  {#if untimed.length}Без таймера: {pct(untimed.at(-1)!)}% без ошибок. {/if}
                </p>
              {/if}
              {#if tries.length > timed.length + untimed.length}
                <p class="muted small">Есть прошлые попытки с другим составом, лимитом или неизвестным режимом; оценки не смешиваются.</p>
              {/if}
              <div class="start-options">
                <Button full icon={Timer} onclick={() => startPaper(q.id, stamp, true)}>Начать с таймером</Button>
                <Button full variant="secondary" onclick={() => startPaper(q.id, stamp, false)}>Без таймера</Button>
              </div>
            </div>
          </Card>
        {/each}
      </div>
    </section>
  {/each}

  <section class="section">
    <div class="section-title"><h2>Скачать с GitHub</h2></div>
    {#if loading}
      <p class="muted small">Загружаю список…</p>
    {:else if error}
      <Card padding="md"><p class="muted small">Не удалось получить список: {error}. Проверьте интернет и попробуйте ещё раз.</p></Card>
    {:else if remote.length}
      <div class="stack">
        {#each remote as f (f.key)}
          <Card padding="md">
            <div class="row q">
              <strong class="grow">{f.name.replace(/\.stolypin\.json$/i, '')}</strong>
              {#if progress[f.key] !== undefined}
                <span class="bar"><ProgressBar value={progress[f.key]} /></span>
              {:else}
                <Button size="sm" icon={CloudDownload} onclick={() => get(f)}>Скачать</Button>
              {/if}
            </div>
          </Card>
        {/each}
      </div>
    {:else if probes.length}
      <p class="muted small row"><Check size={16} /> Все пробники из репозитория уже скачаны.</p>
    {:else}
      <EmptyState icon={ScrollText} title="Пробников пока нет" text="Они появятся, когда в папку olympiads репозитория добавят задания." />
    {/if}
  </section>
</div>

<style>
  .small { font-size: var(--text-sm); }
  .variant { --gap: var(--sp-3); }
  .variant > strong { font-size: var(--text-xl); }
  .paper-preview { --gap: var(--sp-2); }
  .paper-preview p { margin: 0; }
  .paper-time strong { color: var(--ink); }
  .paper-preview a { color: var(--ink); text-decoration: underline; text-underline-offset: 3px; }
  .start-options { display: flex; flex-wrap: wrap; gap: var(--sp-2); }
  .start-options :global(.btn) { width: auto; flex: 1 0 124px; }
  .trend + p { margin-top: 0; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .q { gap: var(--sp-3); }
  .q .muted { font-size: var(--text-xs); }
  .bar { width: 96px; }
  .trend { display: flex; align-items: flex-end; gap: 6px; height: 72px; margin-top: var(--sp-2); }
  .col { flex: 1; max-width: 36px; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; gap: 2px; }
  .col i { width: 100%; border-radius: 4px 4px 2px 2px; background: color-mix(in srgb, var(--accent) 70%, transparent); }
  .col small { font-size: var(--text-2xs); color: var(--ink-3); }
  :global(.acc) { color: var(--accent); }
</style>
