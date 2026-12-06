<script lang="ts">
  import { onMount } from 'svelte';
  import { Search, BookOpen, Play, RotateCcw, ArrowRight, ChevronRight, Award, CircleCheck } from '@lucide/svelte';
  import PageHeader from '$lib/design/components/PageHeader.svelte';
  import IconButton from '$lib/design/components/IconButton.svelte';
  import Card from '$lib/design/components/Card.svelte';
  import Badge from '$lib/design/components/Badge.svelte';
  import Button from '$lib/design/components/Button.svelte';
  import Segmented from '$lib/design/components/Segmented.svelte';
  import ProgressBar from '$lib/design/components/ProgressBar.svelte';
  import PeriodCard from '$lib/components/PeriodCard.svelte';
  import { kb } from '$lib/core/content/kb.svelte';
  import type { LessonItem } from '$lib/core/content/schema';
  import { entriesFor, type ModuleEntry } from '$lib/core/modules';
  import { navigate, router } from '$lib/core/router.svelte';
  import { settings } from '$lib/core/settings.svelte';
  import { pluralN, WORDS } from '$lib/core/utils/format';
  import { duePlan, type LessonState } from '$lib/modules/course/progress';
  import { epochExamState } from '$lib/modules/course/epoch-exam-store';
  import type { EpochExamMap } from '$lib/modules/course/epoch-exam';
  import { computeOlympiadPlan } from '$lib/modules/course/olymp-plan';
  import { courseStats } from '$lib/modules/course/filter';
  import { lessonsInTrack } from '$lib/modules/course/tracks';

  type ExploreTab = 'periods' | 'refs';

  const TAB_STORAGE_KEY = 'stolypin_explore_tab';

  const REF_GROUPS: { id: string; title: string; hrefs: string[] }[] = [
    {
      id: 'chrono',
      title: 'Карты и хронология',
      hrefs: ['/maps?mode=atlas', '/timeline', '/rulers', '/dates', '/graph'],
    },
    {
      id: 'essay',
      title: 'Для эссе и источников',
      hrefs: ['/course/themes', '/course/debates', '/sources', '/terms'],
    },
    {
      id: 'culture',
      title: 'Культура, империя и книги',
      hrefs: ['/culture', '/gallery', '/gubernii', '/reading'],
    },
  ];

  const allTools = entriesFor('explore').filter((t) => t.href !== '/course');
  const assignedHrefs = new Set(REF_GROUPS.flatMap((g) => g.hrefs));
  const extraTools = allTools.filter((t) => !assignedHrefs.has(t.href));

  const groupedTools = REF_GROUPS.map((g, idx) => {
    const items: ModuleEntry[] = g.hrefs
      .map((h) => allTools.find((t) => t.href === h))
      .filter((t): t is ModuleEntry => Boolean(t));
    if (idx === REF_GROUPS.length - 1 && extraTools.length) {
      items.push(...extraTools);
    }
    return { ...g, items };
  }).filter((g) => g.items.length > 0);

  function initialTab(): ExploreTab {
    const q = router.query.get('tab');
    if (q === 'refs' || q === 'periods') return q;
    try {
      const saved = sessionStorage.getItem(TAB_STORAGE_KEY);
      if (saved === 'refs' || saved === 'periods') return saved;
    } catch {
      // Ignore storage access errors in restricted contexts
    }
    return 'periods';
  }

  let activeTab = $state<ExploreTab>(initialTab());
  let prog = $state<Record<string, LessonState>>({});
  let exams = $state<EpochExamMap>({});
  let due = $state<LessonItem[]>([]);
  let next = $state<LessonItem | undefined>();

  $effect(() => {
    try {
      sessionStorage.setItem(TAB_STORAGE_KEY, activeTab);
    } catch {
      // Ignore storage access errors
    }
  });

  onMount(async () => {
    const [plan, ex] = await Promise.all([duePlan(), epochExamState()]);
    prog = plan.state;
    due = plan.due;
    next = plan.next;
    exams = ex;
  });

  const coreLessons = $derived(lessonsInTrack(kb.lessons, 'core'));
  const stats = $derived(courseStats(coreLessons, prog));
  const olymp = $derived(
    computeOlympiadPlan({
      goal: settings.olympiad,
      periods: kb.periods,
      lessons: kb.lessons,
      state: prog,
      exams,
    }),
  );
  const activeEpoch = $derived(olymp.activeEpoch);
  const target = $derived(due[0] ?? activeEpoch?.nextLesson ?? next);
  const targetIsDue = $derived(due.length > 0);
  const targetStarted = $derived(!targetIsDue && !!target && prog[target.id]?.at !== undefined);
</script>

<div class="page">
  <PageHeader title="Эпохи" eyebrow="История России" large>
    {#snippet actions()}
      <IconButton icon={Search} label="Поиск" variant="surface" onclick={() => navigate('/search')} />
    {/snippet}
  </PageHeader>

  {#if kb.lessons.length}
    <Card tone="gold" padding="md" class="course-card">
      <div class="course-top">
        <span class="course-ico"><BookOpen size={20} /></span>
        <div class="grow course-head">
          <span class="eyebrow">Учебный курс</span>
          <strong class="display">Курс истории России</strong>
        </div>
        {#if stats.due > 0}
          <Badge tone="danger">Повтор: {stats.due}</Badge>
        {:else}
          <span class="num course-cnt">{stats.done} / {stats.total}</span>
        {/if}
      </div>

      <ProgressBar value={stats.total ? stats.done / stats.total : 0} color="var(--accent)" height={6} label="Прогресс основного курса" />

      {#if activeEpoch}
        <div class="epoch-road" style:--ec={activeEpoch.color}>
          <a class="er-step" class:done={activeEpoch.coreDone >= activeEpoch.coreTotal} class:cur={activeEpoch.stage === 'lessons'} href="#/course?period={activeEpoch.periodId}">
            <span class="er-dot">{#if activeEpoch.coreDone >= activeEpoch.coreTotal}<CircleCheck size={12} />{:else}<span class="cn-sm">1</span>{/if}</span>
            <span>Уроки · {activeEpoch.coreDone}/{activeEpoch.coreTotal}</span>
          </a>
          <span class="er-arr" aria-hidden="true">→</span>
          <a class="er-step" href="#/course/projects?period={activeEpoch.periodId}">
            <span class="er-dot"><span class="cn-sm">2</span></span>
            <span>Практикум</span>
          </a>
          <span class="er-arr" aria-hidden="true">→</span>
          <a class="er-step" class:done={activeEpoch.examStatus === 'passed'} class:cur={activeEpoch.stage === 'exam'} href="#/course/exam/{activeEpoch.periodId}">
            <span class="er-dot">{#if activeEpoch.examStatus === 'passed'}<CircleCheck size={12} />{:else}<Award size={11} />{/if}</span>
            <span>Зачёт</span>
          </a>
        </div>
      {/if}

      <p class="muted course-sub">
        {#if activeEpoch?.examStatus === 'ready' && !targetIsDue}
          Эпоха <strong>{activeEpoch.short}</strong> пройдена — откройте рубежный зачёт.
        {:else if target}
          {targetIsDue ? 'Пора повторить' : targetStarted ? 'Продолжить урок' : 'Следующий урок'}:
          <strong>{target.title}</strong>
          {#if kb.periodById.get(target.period)}
            · {kb.periodById.get(target.period)!.short}
          {/if}
        {:else}
          Пройдены все {pluralN(stats.total, WORDS.lesson)} основного курса.
        {/if}
      </p>

      <div class="course-acts">
        {#if activeEpoch?.examStatus === 'ready' && !targetIsDue}
          <Button size="sm" icon={Award} href="/course/exam/{activeEpoch.periodId}">
            Сдать зачёт: {activeEpoch.short}
          </Button>
        {:else if target}
          <Button
            size="sm"
            icon={targetIsDue ? RotateCcw : Play}
            href="/lesson/{target.id}"
          >
            {targetIsDue ? 'Повторить' : targetStarted ? 'Продолжить' : 'Начать урок'}
          </Button>
        {/if}
        <Button size="sm" variant="secondary" icon={ArrowRight} href="/course">
          Весь курс · {pluralN(kb.lessons.length, WORDS.lesson)}
        </Button>
      </div>
    </Card>
  {/if}

  <div class="explore-tabs">
    <Segmented
      bind:value={activeTab}
      options={[
        { value: 'periods', label: 'По эпохам', count: kb.periods.length },
        { value: 'refs', label: 'Справочники', count: allTools.length },
      ]}
    />
  </div>

  {#if activeTab === 'periods'}
    <section class="periods-sec" aria-label="Эпохи истории России">
      <div class="stack periods">
        {#each kb.periods as p, i (p.id)}
          <PeriodCard period={p} variant="wide" index={i} />
        {/each}
      </div>
    </section>
  {:else}
    <div class="refs-wrap" aria-label="Справочники и инструменты">
      {#each groupedTools as group (group.id)}
        <section class="ref-group">
          <h2 class="group-title">{group.title}</h2>
          <div class="ref-grid">
            {#each group.items as t (t.href)}
              {@const Icon = t.icon}
              <a class="ref-row" href="#{t.href}" style:--t={t.tint ?? 'var(--accent)'}>
                <span class="ref-ico" aria-hidden="true"><Icon size={18} /></span>
                <span class="ref-body">
                  <strong>{t.title}</strong>
                  {#if t.description}<small>{t.description}</small>{/if}
                </span>
                <ChevronRight size={16} class="ref-arr" aria-hidden="true" />
              </a>
            {/each}
          </div>
        </section>
      {/each}
    </div>
  {/if}
</div>

<style>
  :global(.course-card) { display: flex; flex-direction: column; gap: var(--sp-3); margin-top: var(--sp-2); }
  .course-top { display: flex; align-items: center; gap: var(--sp-3); }
  .course-ico { width: 42px; height: 42px; flex: none; border-radius: 12px; display: grid; place-items: center; background: var(--accent); color: var(--on-accent); box-shadow: var(--shadow-1); }
  .course-head { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
  .course-head strong { font-size: var(--text-xl); line-height: 1.15; }
  .course-cnt { flex: none; white-space: nowrap; font-size: var(--text-sm); font-weight: 700; color: var(--ink-2); }
  .course-sub { margin: 0; font-size: var(--text-sm); line-height: 1.4; }
  .course-sub strong { color: var(--ink); font-weight: 650; }
  .epoch-road {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 5px;
  }
  .er-step {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 8px;
    border-radius: var(--r-full);
    border: 1px solid var(--line);
    background: var(--surface);
    color: var(--ink-2);
    font-size: var(--text-2xs);
    font-weight: 650;
    text-decoration: none;
  }
  .er-step.cur {
    border-color: color-mix(in srgb, var(--ec, var(--accent)) 55%, var(--line));
    color: var(--ink);
  }
  .er-step.done {
    border-color: color-mix(in srgb, var(--success) 45%, var(--line));
    color: var(--success);
  }
  .er-dot {
    width: 18px;
    height: 18px;
    flex: none;
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    line-height: 1;
    letter-spacing: 0;
    text-indent: 0;
    text-align: center;
    font-family: var(--font-ui);
    font-size: 10px;
    font-weight: 700;
    font-variant-numeric: lining-nums proportional-nums;
    font-feature-settings: normal;
    contain: layout paint;
    background: var(--surface-2);
  }
  .er-step.cur .er-dot { background: var(--ec, var(--accent)); color: #fff; }
  .er-step.done .er-dot { background: var(--success); color: #fff; }
  .er-arr { color: var(--ink-3); font-size: var(--text-xs); }
  .course-acts { display: flex; flex-wrap: wrap; gap: var(--sp-2); }

  .explore-tabs { margin-top: var(--sp-4); }

  .periods-sec { margin-top: var(--sp-4); }
  .periods { --gap: var(--sp-4); }

  .refs-wrap {
    margin-top: var(--sp-4);
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
  }
  .group-title {
    margin: 0 0 var(--sp-2);
    font-size: var(--text-xs);
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--ink-3);
  }
  .ref-grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 8px;
  }
  @media (min-width: 640px) {
    .ref-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
  .ref-row {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 14px;
    border-radius: var(--r-md);
    border: 1px solid var(--line);
    background: var(--surface);
    color: var(--ink);
    text-decoration: none;
    box-shadow: var(--shadow-1);
    transition: border-color var(--dur-2), transform var(--dur-2), background var(--dur-2);
    min-width: 0;
  }
  .ref-row:hover {
    border-color: color-mix(in srgb, var(--t) 45%, var(--line));
    background: color-mix(in srgb, var(--t) 5%, var(--surface));
  }
  .ref-row:active { transform: scale(0.985); }

  .ref-ico {
    width: 38px;
    height: 38px;
    flex: none;
    border-radius: 10px;
    display: grid;
    place-items: center;
    background: color-mix(in srgb, var(--t) 18%, var(--surface));
    border: 1px solid color-mix(in srgb, var(--t) 28%, transparent);
    color: color-mix(in srgb, var(--t) 58%, var(--ink) 42%);
  }
  .ref-body {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .ref-body strong {
    font-size: var(--text-md);
    font-weight: 680;
    line-height: 1.25;
    white-space: normal;
  }
  .ref-body small {
    font-size: var(--text-xs);
    color: var(--ink-2);
    line-height: 1.35;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .ref-row :global(.ref-arr) {
    flex: none;
    color: var(--ink-3);
    opacity: 0.7;
  }
</style>
