<script lang="ts">
  /**
   * «Курс» — visual branching curriculum tree («Дерево курса»):
   * Each epoch shows its main sequential trunk (politics, reforms, wars, economy, diplomacy + 1 culture overview)
   * connected by a vertical route spine, with «Спецтемы» and «Культура эпохи» branching visually off the trunk
   * right inside their own epoch (collapsible on tap so they stay handy without crowding the main path),
   * and an optional, skippable, zero-repetition «Рубежный зачёт эпохи» at the end of the trunk.
   */
  import { onMount, tick } from 'svelte';
  import { slide } from 'svelte/transition';
  import {
    BookOpen,
    RotateCcw,
    CircleCheck,
    Play,
    ChevronDown,
    Scale,
    ArrowRight,
    Route,
    ScrollText,
    Compass,
    Award,
    SkipForward,
    GitBranch,
    Palette,
    Flag,
  } from '@lucide/svelte';
  import PageHeader from '$lib/design/components/PageHeader.svelte';
  import Card from '$lib/design/components/Card.svelte';
  import Badge from '$lib/design/components/Badge.svelte';
  import Chip from '$lib/design/components/Chip.svelte';
  import Segmented from '$lib/design/components/Segmented.svelte';
  import EmptyState from '$lib/design/components/EmptyState.svelte';
  import ProgressBar from '$lib/design/components/ProgressBar.svelte';
  import { kb } from '$lib/core/content/kb.svelte';
  import type { LessonItem } from '$lib/core/content/schema';
  import { router } from '$lib/core/router.svelte';
  import { settings } from '$lib/core/settings.svelte';
  import { openSheet, toast } from '$lib/core/ui.svelte';
  import { pluralN, WORDS } from '$lib/core/utils/format';
  import { duePlan, daysUntil, type LessonState } from './progress';
  import { courseStats, extractLessonDebates, filterLessons, type LessonFilter } from './filter';
  import { extractDocumentProjects } from './projects';
  import { CROSS_THEMES } from './themes';
  import { epochBranches, lessonsInTrack, trackCounts } from './tracks';
  import type { EpochExamMap } from './epoch-exam';
  import { epochExamState, markEpochExamSkipped } from './epoch-exam-store';
  import { computeOlympiadPlan, formatGoalDate } from './olymp-plan';
  import OlympiadGoalSheet from './OlympiadGoalSheet.svelte';

  let prog = $state<Record<string, LessonState>>({});
  let exams = $state<EpochExamMap>({});
  let due = $state<LessonItem[]>([]);
  let selectedPeriod = $state<string | null>(router.query.get('period') || null);
  let statusFilter = $state<LessonFilter>('all');
  let expanded = $state<Record<string, boolean>>({});
  /** Per-epoch open state for side branches (`${periodId}:special` / `${periodId}:culture`). */
  let openBranches = $state<Record<string, boolean>>({});
  let chipsEl = $state<HTMLElement | null>(null);

  onMount(async () => {
    const [plan, examMap] = await Promise.all([duePlan(), epochExamState()]);
    prog = plan.state;
    due = plan.due;
    exams = examMap;
    const coreLessons = lessonsInTrack(kb.lessons, 'core');
    const firstDue = due[0];
    const firstNext =
      coreLessons.find((l) => prog[l.id]?.at !== undefined && !prog[l.id]?.done) ??
      coreLessons.find((l) => !prog[l.id]?.done);
    const initial = selectedPeriod ?? firstDue?.period ?? firstNext?.period ?? kb.periods[0]?.id;
    if (initial) expanded[initial] = true;
    if (selectedPeriod) {
      await tick();
      chipsEl?.querySelector<HTMLElement>('[aria-pressed="true"]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
    }
  });

  const counts = $derived(trackCounts(kb.lessons));
  const coreLessons = $derived(lessonsInTrack(kb.lessons, 'core'));
  const coreStats = $derived(courseStats(coreLessons, prog));
  const allStats = $derived(courseStats(kb.lessons, prog));
  const debatesCount = $derived(extractLessonDebates(kb.lessons).length);
  const projectsCount = $derived(extractDocumentProjects(kb.lessons).length);
  const olymp = $derived(
    computeOlympiadPlan({
      goal: settings.olympiad,
      periods: kb.periods,
      lessons: kb.lessons,
      state: prog,
      exams,
    }),
  );

  function openGoalSheet() {
    openSheet({ component: OlympiadGoalSheet, title: 'Маршрут до олимпиады' });
  }

  const periodsWithLessons = $derived(
    kb.periods.filter((p) => kb.lessons.some((l) => l.period === p.id)),
  );

  const scopeAll = $derived(
    selectedPeriod ? kb.lessons.filter((l) => l.period === selectedPeriod) : kb.lessons,
  );
  const scopeCore = $derived(
    selectedPeriod ? coreLessons.filter((l) => l.period === selectedPeriod) : coreLessons,
  );
  const activeNext = $derived.by(() => {
    return (
      scopeCore.find((l) => prog[l.id]?.at !== undefined && !prog[l.id]?.done) ??
      scopeCore.find((l) => !prog[l.id]?.done) ??
      scopeAll.find((l) => !prog[l.id]?.done)
    );
  });

  const filteredIds = $derived(
    new Set(filterLessons(kb.lessons, prog, { period: selectedPeriod, filter: statusFilter }).map((l) => l.id)),
  );

  const groups = $derived(
    periodsWithLessons
      .filter((p) => !selectedPeriod || p.id === selectedPeriod)
      .map((p) => {
        const b = epochBranches(kb.lessons, p.id);
        const core = b.core.filter((l) => filteredIds.has(l.id));
        const special = b.special.filter((l) => filteredIds.has(l.id));
        const culture = b.culture.filter((l) => filteredIds.has(l.id));
        return {
          p,
          allCore: b.core,
          allSpecial: b.special,
          allCulture: b.culture,
          core,
          special,
          culture,
          visibleTotal: core.length + special.length + culture.length,
        };
      })
      .filter((g) => g.visibleTotal > 0),
  );

  const isExpanded = (pid: string) => !!selectedPeriod || statusFilter !== 'all' || !!expanded[pid];
  const toggleGroup = (pid: string) => {
    expanded[pid] = !expanded[pid];
  };
  const isBranchOpen = (pid: string, kind: 'special' | 'culture') =>
    statusFilter !== 'all' || !!openBranches[`${pid}:${kind}`];
  const toggleBranch = (pid: string, kind: 'special' | 'culture') => {
    const key = `${pid}:${kind}`;
    openBranches[key] = !openBranches[key];
  };

  const doneIn = (ls: readonly LessonItem[]) => ls.filter((l) => prog[l.id]?.done).length;
  const status = (l: LessonItem) => {
    const s = prog[l.id];
    if (!s?.done) return s?.at ? 'начат' : '';
    if (!s.due) return 'выучен';
    return s.due <= Date.now() ? 'пора повторить' : `повтор через ${pluralN(daysUntil(s.due), WORDS.day)}`;
  };

  async function skipEpochExam(periodId: string, shortName: string) {
    const rec = await markEpochExamSkipped(periodId);
    exams = { ...exams, [periodId]: rec };
    toast(`Зачёт «${shortName}» пропущен`);
  }
</script>

<div class="page">
  <PageHeader title="Курс" eyebrow="Олимпиадная программа" back="/explore" />

  {#if !kb.lessons.length}
    <EmptyState icon={BookOpen} title="Уроков пока нет" text="Они появятся с обновлением материалов." />
  {:else}
    <div class="summary-bar">
      <div class="row summary-row">
        <span class="muted small">
          Основной маршрут: <strong>{coreStats.done} из {coreStats.total}</strong>
          <span class="branch-hint"> · ответвления: {counts.special} спецтем, {counts.culture} по культуре</span>
        </span>
        {#if allStats.due > 0}<Badge tone="danger">К повторению: {allStats.due}</Badge>{/if}
      </div>
      <ProgressBar value={coreStats.total ? coreStats.done / coreStats.total : 0} color="var(--accent)" height={6} label="Прогресс основного маршрута" />
    </div>

    <button type="button" class="olymp-bar surface" class:active={!!olymp.track} class:sprint={olymp.phase === 'sprint'} onclick={openGoalSheet}>
      <span class="ob-ico" aria-hidden="true"><Flag size={16} /></span>
      <span class="grow ob-txt">
        {#if olymp.track}
          <span class="ob-top">
            <strong>{olymp.track.title}</strong>
            {#if olymp.daysLeft !== null && olymp.daysLeft >= 0}
              <span class="ob-days num">
                {olymp.daysLeft === 0 ? 'Тур сегодня' : `до тура ${pluralN(olymp.daysLeft, WORDS.day)}`}
                {#if olymp.goal?.date} · {formatGoalDate(olymp.goal.date)}{/if}
              </span>
            {/if}
          </span>
          <small>{olymp.rhythmLine}</small>
        {:else}
          <strong>Маршрут до олимпиады</strong>
          <small>Выберите ВсОШ или перечневые и дату тура — рассчитаем недельный темп</small>
        {/if}
      </span>
      <span class="ob-act">{olymp.track ? 'Изм.' : 'Задать'}</span>
    </button>

    {#if due.length}
      <Card href="/lesson/{due[0]!.id}" padding="md" class="banner">
        <div class="row head">
          <RotateCcw size={20} class="acc" />
          <span class="grow">
            <strong>Повторить: {due[0]!.title}</strong>
            <small class="muted">{due.length > 1 ? `и ещё ${pluralN(due.length - 1, WORDS.lesson)}` : 'вспомнить по памяти, потом проверка'}</small>
          </span>
          <Badge tone="danger">{due.length}</Badge>
        </div>
      </Card>
    {/if}

    {#if activeNext}
      <Card tone="gold" padding="lg" href="/lesson/{activeNext.id}" class="banner">
        <div class="row head">
          <Play size={22} class="play-ico" />
          <span class="grow">
            <span class="eyebrow">{prog[activeNext.id]?.at ? 'Продолжить' : 'Следующий урок'}</span>
            <strong class="display big">{activeNext.title}</strong>
            <small class="muted">{kb.periodById.get(activeNext.period)?.short}{activeNext.minutes ? ` · ${activeNext.minutes} мин` : ''}</small>
          </span>
        </div>
      </Card>
    {/if}

    <div class="controls">
      <div class="hscroll period-chips" bind:this={chipsEl}>
        <Chip selected={selectedPeriod === null} onclick={() => (selectedPeriod = null)}>Все эпохи</Chip>
        {#each periodsWithLessons as p (p.id)}
          <Chip
            selected={selectedPeriod === p.id}
            color={p.color}
            onclick={() => {
              selectedPeriod = selectedPeriod === p.id ? null : p.id;
              expanded[p.id] = true;
            }}
          >
            {p.short}
          </Chip>
        {/each}
      </div>

      <div class="quick-row hscroll">
        {#if projectsCount > 0}
          <a class="tool-link surface" href="#/course/projects{selectedPeriod ? `?period=${selectedPeriod}` : ''}">
            <ScrollText size={14} class="gold-ico" />
            <span>Проекты</span>
            <small class="muted num">{projectsCount}</small>
            <ArrowRight size={13} />
          </a>
        {/if}
        <a class="tool-link surface" href="#/course/themes">
          <Route size={14} class="gold-ico" />
          <span>Линии</span>
          <small class="muted num">{CROSS_THEMES.length}</small>
          <ArrowRight size={13} />
        </a>
        {#if debatesCount > 0}
          <a class="tool-link surface" href="#/course/debates{selectedPeriod ? `?period=${selectedPeriod}` : ''}">
            <Scale size={14} class="gold-ico" />
            <span>Споры</span>
            <small class="muted num">{debatesCount}</small>
            <ArrowRight size={13} />
          </a>
        {/if}
        <a class="tool-link surface" href="#/maps">
          <Compass size={14} class="gold-ico" />
          <span>Карты</span>
          <ArrowRight size={13} />
        </a>
      </div>

      <Segmented
        bind:value={statusFilter}
        options={[
          { value: 'all', label: 'Все', count: scopeAll.length },
          { value: 'todo', label: 'Новые' },
          { value: 'due', label: 'Повтор', count: allStats.due || undefined },
          { value: 'done', label: 'Пройдены', count: allStats.done || undefined },
        ]}
      />
    </div>

    {#if !groups.length}
      <EmptyState
        icon={BookOpen}
        title="По фильтру уроков нет"
        text={statusFilter === 'due' ? 'На сегодня повторений нет — можно идти дальше по курсу.' : 'Попробуйте выбрать другую эпоху или статус.'}
      />
    {:else}
      {#each groups as g (g.p.id)}
        {@const open = isExpanded(g.p.id)}
        {@const doneCore = doneIn(g.allCore)}
        {@const doneSpec = doneIn(g.allSpecial)}
        {@const doneCult = doneIn(g.allCulture)}
        {@const examRec = exams[g.p.id]}
        {@const hasBranches = g.special.length > 0 || g.culture.length > 0}
        <section class="group" style:--c={g.p.color}>
          <button
            type="button"
            class="group-head"
            aria-expanded={open}
            onclick={() => toggleGroup(g.p.id)}
          >
            <span class="dot" aria-hidden="true"></span>
            <span class="grow g-title">
              <strong>{g.p.title}</strong>
              <small class="muted">
                {doneCore} из {g.allCore.length} осн.
                {#if g.allSpecial.length > 0 || g.allCulture.length > 0}
                  · +{g.allSpecial.length + g.allCulture.length} в ветках
                {/if}
                · {g.p.range}
              </small>
            </span>
            <ChevronDown size={18} class={open ? 'chev open' : 'chev'} />
          </button>
          <ProgressBar value={g.allCore.length ? doneCore / g.allCore.length : 0} color={g.p.color} height={4} />

          {#if open}
            <div class="tree" transition:slide={{ duration: 220 }}>
              <!-- Main vertical trunk of the epoch -->
              {#if g.core.length > 0}
                <div class="trunk">
                  {#each g.core as l, idx (l.id)}
                    {@const s = status(l)}
                    {@const isDone = !!prog[l.id]?.done}
                    {@const isStarted = !isDone && prog[l.id]?.at !== undefined}
                    <div class="trunk-row">
                      <span class="node num" class:done={isDone} class:started={isStarted} aria-hidden="true">
                        {#if isDone}<CircleCheck size={14} />{:else}<span class="cn-t">{idx + 1}</span>{/if}
                      </span>
                      <a class="item surface" href="#/lesson/{l.id}">
                        <span class="grow">
                          <strong>{l.title}</strong>
                          {#if s}
                            <span class="meta-line">
                              <small class:due={s === 'пора повторить'}>{s}</small>
                            </span>
                          {/if}
                        </span>
                        {#if l.minutes}<small class="muted num dur">{l.minutes} мин</small>{/if}
                      </a>
                    </div>
                  {/each}
                </div>
              {/if}

              <!-- Visual side branches right inside the epoch: Спецтемы & Культура -->
              {#if hasBranches}
                <div class="branches" aria-label="Ответвления эпохи">
                  {#if g.special.length > 0}
                    {@const bOpen = isBranchOpen(g.p.id, 'special')}
                    <div class="branch-unit">
                      <span class="elbow" aria-hidden="true"></span>
                      <div class="branch-box surface">
                        <button
                          type="button"
                          class="branch-head"
                          aria-expanded={bOpen}
                          onclick={() => toggleBranch(g.p.id, 'special')}
                        >
                          <span class="b-ico special"><GitBranch size={15} /></span>
                          <span class="grow b-txt">
                            <strong>Ветка · Спецтемы</strong>
                            <small class="muted">{doneSpec} из {g.allSpecial.length} · города, договоры, деньги, награды, хронология</small>
                          </span>
                          <span class="b-count num">{g.special.length}</span>
                          <ChevronDown size={16} class={bOpen ? 'chev open' : 'chev'} />
                        </button>
                        {#if bOpen}
                          <div class="branch-list" transition:slide={{ duration: 200 }}>
                            {#each g.special as l (l.id)}
                              {@const s = status(l)}
                              {@const isDone = !!prog[l.id]?.done}
                              <a class="b-item" href="#/lesson/{l.id}">
                                <span class="b-dot" class:done={isDone} aria-hidden="true"></span>
                                <span class="grow">
                                  <strong>{l.title}</strong>
                                  {#if s}<small class:due={s === 'пора повторить'}>{s}</small>{/if}
                                </span>
                                {#if l.minutes}<small class="muted num dur">{l.minutes} мин</small>{/if}
                              </a>
                            {/each}
                          </div>
                        {/if}
                      </div>
                    </div>
                  {/if}

                  {#if g.culture.length > 0}
                    {@const cOpen = isBranchOpen(g.p.id, 'culture')}
                    <div class="branch-unit">
                      <span class="elbow" aria-hidden="true"></span>
                      <div class="branch-box surface">
                        <button
                          type="button"
                          class="branch-head"
                          aria-expanded={cOpen}
                          onclick={() => toggleBranch(g.p.id, 'culture')}
                        >
                          <span class="b-ico culture"><Palette size={15} /></span>
                          <span class="grow b-txt">
                            <strong>Ветка · Культура эпохи</strong>
                            <small class="muted">{doneCult} из {g.allCulture.length} · живопись, архитектура, музыка, литература, наука</small>
                          </span>
                          <span class="b-count num">{g.culture.length}</span>
                          <ChevronDown size={16} class={cOpen ? 'chev open' : 'chev'} />
                        </button>
                        {#if cOpen}
                          <div class="branch-list" transition:slide={{ duration: 200 }}>
                            {#each g.culture as l (l.id)}
                              {@const s = status(l)}
                              {@const isDone = !!prog[l.id]?.done}
                              <a class="b-item" href="#/lesson/{l.id}">
                                <span class="b-dot" class:done={isDone} aria-hidden="true"></span>
                                <span class="grow">
                                  <strong>{l.title}</strong>
                                  {#if s}<small class:due={s === 'пора повторить'}>{s}</small>{/if}
                                </span>
                                {#if l.minutes}<small class="muted num dur">{l.minutes} мин</small>{/if}
                              </a>
                            {/each}
                          </div>
                        {/if}
                      </div>
                    </div>
                  {/if}
                </div>
              {/if}

              <!-- Terminal node of the epoch trunk: optional zero-repetition Epoch Exam -->
              <div class="exam-unit">
                <span class="node exam-node" class:done={examRec?.status === 'passed'} aria-hidden="true">
                  <Award size={14} />
                </span>
                <div class="exam-row surface" class:passed={examRec?.status === 'passed'} class:skipped={examRec?.status === 'skipped'}>
                  <div class="grow exam-txt">
                    <strong>Рубежный зачёт эпохи</strong>
                    {#if examRec?.status === 'passed'}
                      <small class="ok-t">Сдан: {examRec.score} из {examRec.total} · без повтора уроков</small>
                    {:else if examRec?.status === 'skipped'}
                      <small class="muted">Пропущен — можно пройти в любой момент</small>
                    {:else}
                      <small class="muted">18 свежих вопросов и 2 источника · без повторов · можно пропустить</small>
                    {/if}
                  </div>
                  <div class="exam-btns">
                    <a class="ebtn primary" href="#/course/exam/{g.p.id}">
                      {examRec?.status === 'passed' ? 'Ещё раз' : 'Пройти'}
                    </a>
                    {#if !examRec}
                      <button
                        type="button"
                        class="ebtn ghost"
                        aria-label="Пропустить зачёт «{g.p.short}»"
                        onclick={() => skipEpochExam(g.p.id, g.p.short)}
                      >
                        <SkipForward size={13} /> Пропустить
                      </button>
                    {/if}
                  </div>
                </div>
              </div>
            </div>
          {/if}
        </section>
      {/each}
    {/if}

    <p class="muted small note">
      По центру каждой эпохи идёт основной маршрут (политика, реформы, войны, экономика и общий обзор культуры), а углублённая культура и спецтемы отходят аккуратными ветками прямо внутри своей эпохи.
    </p>
  {/if}
</div>

<style>
  .summary-bar { display: flex; flex-direction: column; gap: 6px; margin-bottom: var(--sp-3); }
  .summary-row { justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 6px; }
  .branch-hint { color: var(--ink-3); font-size: var(--text-xs); }
  .olymp-bar {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 10px 12px;
    margin-bottom: var(--sp-3);
    border-radius: var(--r-md);
    border: 1px solid var(--line);
    color: var(--ink);
    text-align: left;
    cursor: pointer;
  }
  .olymp-bar.active {
    background: var(--gold-soft);
    border-color: color-mix(in srgb, var(--gold) 40%, var(--line));
  }
  .olymp-bar.sprint {
    background: color-mix(in srgb, var(--accent-soft) 65%, var(--surface));
    border-color: color-mix(in srgb, var(--accent) 42%, var(--line));
  }
  .ob-ico {
    width: 32px;
    height: 32px;
    flex: none;
    border-radius: 9px;
    display: grid;
    place-items: center;
    background: var(--accent-soft);
    color: var(--accent);
  }
  .ob-txt { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .ob-top { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
  .ob-txt strong { font-size: var(--text-sm); line-height: 1.25; }
  .ob-days { font-size: var(--text-2xs); font-weight: 700; color: var(--accent); }
  .ob-txt small { font-size: var(--text-xs); color: var(--ink-2); line-height: 1.3; }
  .ob-act { font-size: var(--text-xs); font-weight: 650; color: var(--accent); flex: none; }
  :global(.banner) { margin-bottom: var(--sp-3); }
  .head { gap: var(--sp-3); align-items: center; }
  .head .grow { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .head :global(.play-ico) { flex: none; }
  .big { font-size: var(--text-xl); }
  .small { font-size: var(--text-sm); }
  .controls { display: flex; flex-direction: column; gap: var(--sp-3); margin: var(--sp-2) 0 var(--sp-4); }
  .quick-row { display: flex; align-items: center; gap: var(--sp-2); }
  .tool-link {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 7px 11px;
    border-radius: var(--r-md);
    border: 1px solid var(--line);
    color: var(--ink);
    font-size: var(--text-xs);
    font-weight: 600;
    text-decoration: none;
    white-space: nowrap;
    flex: none;
  }
  .tool-link :global(.gold-ico) { color: var(--gold); flex: none; }

  .group { margin-top: var(--sp-4); }
  .group-head {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    width: 100%;
    padding: 6px 2px var(--sp-2);
    border: 0;
    background: none;
    color: var(--ink);
    text-align: left;
    cursor: pointer;
  }
  .dot { width: 10px; height: 10px; flex: none; border-radius: 50%; background: var(--c); }
  .g-title { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
  .g-title strong { font-family: var(--font-display); font-size: var(--text-xl); line-height: 1.15; }
  .g-title small { font-size: var(--text-xs); }
  :global(.chev) { flex: none; color: var(--ink-3); transition: transform var(--dur-2) var(--ease-out); }
  :global(.chev.open) { transform: rotate(180deg); }

  /* Visual branching route tree inside each epoch */
  .tree {
    position: relative;
    margin-top: var(--sp-3);
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .tree::before {
    content: '';
    position: absolute;
    left: 12px;
    top: 18px;
    bottom: 22px;
    width: 2px;
    background: color-mix(in srgb, var(--c) 28%, var(--line));
    border-radius: 2px;
  }

  .trunk { display: flex; flex-direction: column; gap: 8px; }
  .trunk-row, .exam-unit {
    position: relative;
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .node {
    position: relative;
    z-index: 1;
    width: 26px;
    height: 26px;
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
    font-size: 12px;
    font-weight: 700;
    font-variant-numeric: lining-nums proportional-nums;
    font-feature-settings: normal;
    contain: layout paint;
    background: var(--surface);
    color: var(--c);
    border: 2px solid color-mix(in srgb, var(--c) 55%, var(--line));
    transition: background-color 180ms ease, border-color 180ms ease, transform 160ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  .node.started {
    background: color-mix(in srgb, var(--c) 14%, var(--surface));
    border-color: var(--c);
  }
  .node.done {
    background: var(--success);
    border-color: var(--success);
    color: #fff;
  }
  .exam-node {
    background: color-mix(in srgb, var(--c) 12%, var(--surface));
    border-style: dashed;
    border-color: var(--c);
  }

  .item {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    padding: 11px 13px;
    border-radius: var(--r-md);
    border: 1px solid var(--line);
    color: var(--ink);
    text-decoration: none;
    transition: border-color 180ms ease, box-shadow 200ms cubic-bezier(0.22, 1, 0.36, 1), transform 160ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  @media (hover: hover) {
    .item:hover { border-color: color-mix(in srgb, var(--c) 45%, var(--line)); box-shadow: var(--shadow-2); transform: translateY(-1px); }
  }
  .item:active { transform: scale(0.985); }
  .item .grow { display: flex; flex-direction: column; gap: 2px; min-width: 0; font-size: var(--text-sm); }
  .item strong { line-height: 1.3; }
  .meta-line { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .item small, .b-item small { font-size: var(--text-xs); color: var(--ink-3); }
  .item small.due, .b-item small.due { color: var(--danger); font-weight: 650; }
  .dur { white-space: nowrap; flex: none; }

  /* Side branches extending off the vertical trunk */
  .branches {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 2px 0;
  }
  .branch-unit {
    position: relative;
    display: flex;
    align-items: flex-start;
    padding-left: 34px;
  }
  .elbow {
    position: absolute;
    left: 12px;
    top: 0;
    width: 22px;
    height: 24px;
    border-left: 2px solid color-mix(in srgb, var(--c) 42%, var(--line));
    border-bottom: 2px solid color-mix(in srgb, var(--c) 42%, var(--line));
    border-bottom-left-radius: 10px;
  }
  .branch-box {
    flex: 1;
    min-width: 0;
    border-radius: var(--r-md);
    border: 1px solid color-mix(in srgb, var(--c) 24%, var(--line));
    overflow: hidden;
  }
  .branch-head {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 12px;
    border: 0;
    background: color-mix(in srgb, var(--c) 4%, var(--surface));
    color: var(--ink);
    text-align: left;
    font: inherit;
    cursor: pointer;
  }
  .b-ico {
    width: 28px;
    height: 28px;
    flex: none;
    border-radius: 8px;
    display: grid;
    place-items: center;
    background: color-mix(in srgb, var(--c) 12%, var(--surface));
    color: var(--c);
  }
  .b-ico.culture {
    background: color-mix(in srgb, var(--gold) 18%, var(--surface));
    color: var(--gold);
  }
  .b-txt { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
  .b-txt strong { font-size: var(--text-sm); line-height: 1.25; }
  .b-txt small { font-size: 11px; line-height: 1.3; }
  .b-count {
    font-size: var(--text-xs);
    font-weight: 700;
    color: var(--ink-3);
    padding: 0 2px;
    flex: none;
  }
  .branch-list {
    display: flex;
    flex-direction: column;
    border-top: 1px solid var(--line);
    padding: 4px 8px 6px 14px;
    background: var(--bg);
  }
  .b-item {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 6px;
    border-radius: var(--r-sm);
    color: var(--ink);
    text-decoration: none;
    font-size: var(--text-sm);
  }
  .b-item:hover { background: var(--surface); }
  .b-item .grow { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
  .b-item strong { font-weight: 600; line-height: 1.3; }
  .b-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex: none;
    border: 2px solid color-mix(in srgb, var(--c) 55%, var(--line));
    background: var(--surface);
  }
  .b-dot.done { background: var(--success); border-color: var(--success); }

  .exam-row {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    flex-wrap: wrap;
    padding: var(--sp-3);
    border-radius: var(--r-md);
    border: 1px dashed color-mix(in srgb, var(--c) 45%, var(--line));
    background: color-mix(in srgb, var(--c) 4%, var(--surface));
  }
  .exam-row.passed {
    border-style: solid;
    border-color: color-mix(in srgb, var(--success) 45%, var(--line));
    background: color-mix(in srgb, var(--success) 6%, var(--surface));
  }
  .exam-row.skipped { opacity: 0.78; }
  .exam-txt { display: flex; flex-direction: column; gap: 2px; min-width: 150px; font-size: var(--text-sm); }
  .exam-txt small { font-size: var(--text-xs); line-height: 1.35; }
  .ok-t { color: var(--success); font-weight: 650; }
  .exam-btns { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  .ebtn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 6px 12px;
    border-radius: var(--r-md);
    font: inherit;
    font-size: var(--text-xs);
    font-weight: 700;
    text-decoration: none;
    cursor: pointer;
    white-space: nowrap;
  }
  .ebtn.primary { border: 0; background: var(--c); color: #fff; }
  .ebtn.ghost { border: 1px solid var(--line); background: var(--surface); color: var(--ink-2); }

  .note { margin-top: var(--sp-5); line-height: 1.5; }
  :global(.acc) { color: var(--accent); flex: none; }
</style>
