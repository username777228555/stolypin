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
    Layers,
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
  import Button from '$lib/design/components/Button.svelte';
  import EmptyState from '$lib/design/components/EmptyState.svelte';
  import ProgressBar from '$lib/design/components/ProgressBar.svelte';
  import { kb } from '$lib/core/content/kb.svelte';
  import type { LessonItem } from '$lib/core/content/schema';
  import { router } from '$lib/core/router.svelte';
  import { motionOK, settings, systemReducedMotion } from '$lib/core/settings.svelte';
  import { haptic } from '$lib/core/platform';
  import { openSheet, toast } from '$lib/core/ui.svelte';
  import { pluralN, WORDS } from '$lib/core/utils/format';
  import { duePlan, daysUntil, type LessonState } from './progress';
  import { courseStats, extractLessonDebates, filterLessons, type LessonFilter } from './filter';
  import { extractDocumentProjects } from './projects';
  import { CROSS_THEMES } from './themes';
  import { epochBranches, lessonsInTrack } from './tracks';
  import { pickStudyFocus } from './study-focus';
  import type { EpochExamMap } from './epoch-exam';
  import { epochExamState, markEpochExamSkipped } from './epoch-exam-store';
  import { computeOlympiadPlan, formatGoalDate } from './olymp-plan';
  import OlympiadGoalSheet from './OlympiadGoalSheet.svelte';
  import CourseAtlas, { type CourseAtlasEntry } from './CourseAtlas.svelte';
  import AtlasPassage, { type Passage } from './AtlasPassage.svelte';

  interface CourseView {
    period: string | null;
    filter: LessonFilter;
    expanded: Record<string, boolean>;
    branches: Record<string, boolean>;
  }
  const filters = ['all', 'todo', 'due', 'done'] as const;
  const restored = history.state?.stolypinCourse as CourseView | undefined;
  const returnFocus = history.state?.stolypinCourseFocus as string | undefined;
  const requestedPeriod = restored ? restored.period : router.query.get('period');

  let prog = $state<Record<string, LessonState>>({});
  let exams = $state<EpochExamMap>({});
  let due = $state<LessonItem[]>([]);
  let next = $state<LessonItem | undefined>();
  let loaded = $state(false);
  let initialPeriod = $state<string | undefined>();
  let selectedPeriod = $state<string | null>(
    requestedPeriod && kb.lessons.some((l) => l.period === requestedPeriod) ? requestedPeriod : null,
  );
  let statusFilter = $state<LessonFilter>(restored && filters.includes(restored.filter) ? restored.filter : 'all');
  let expanded = $state<Record<string, boolean>>(restored?.expanded ?? {});
  let openBranches = $state<Record<string, boolean>>(restored?.branches ?? {});
  let pageEl = $state<HTMLElement | null>(null);
  let studyEl = $state<HTMLElement>();
  let passage = $state<Passage>();
  let passageTicket = 0;
  let passageFrame = 0;
  let passageTimer: ReturnType<typeof setTimeout> | undefined;

  function clearPassage() {
    passageTicket++;
    cancelAnimationFrame(passageFrame);
    clearTimeout(passageTimer);
    passage = undefined;
  }

  $effect(() => { if (!motionOK()) clearPassage(); });
  onMount(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    preference.addEventListener('change', clearPassage);
    window.addEventListener('resize', clearPassage);
    return () => {
      preference.removeEventListener('change', clearPassage);
      window.removeEventListener('resize', clearPassage);
      clearPassage();
    };
  });

  // The filters and open groups belong to this history entry, not to the app-wide route or profile.
  $effect(() => {
    const view: CourseView = {
      period: selectedPeriod, filter: statusFilter,
      expanded: $state.snapshot(expanded), branches: $state.snapshot(openBranches),
    };
    if (router.path !== '/course') return;
    try {
      history.replaceState({ ...history.state, stolypinCourse: view }, '');
    } catch { /* the list still works if browser history is unavailable */ }
  });

  function rememberEntry(event: MouseEvent, key: string) {
    // A keyboard user returning from the lesson should land on the originating control, not at the top.
    try {
      history.replaceState({ ...history.state, stolypinCourseFocus: event.detail === 0 ? key : undefined }, '');
    } catch { /* continuing does not depend on history state */ }
  }

  function restoreEntryFocus() {
    if (!returnFocus || !pageEl) return;
    const origin = recommendation && returnFocus === `step:${recommendation.href}`
      ? pageEl.querySelector<HTMLElement>('.course-next .btn')
      : [...pageEl.querySelectorAll<HTMLAnchorElement>('.tree a[href]')].find((a) => a.getAttribute('href') === returnFocus);
    (origin ?? pageEl.querySelector<HTMLElement>('.lesson-filters [aria-pressed="true"]'))?.focus({ preventScroll: true });
  }

  function selectPeriod(periodId: string | null, anchor?: () => HTMLButtonElement | undefined) {
    // Update the actual recommendation first; the ink must never gate the action.
    const previousDestination = recommendation?.href;
    clearPassage();
    const ticket = passageTicket;
    selectedPeriod = periodId;
    if (periodId) expanded[periodId] = true;
    if (!periodId || !anchor || !motionOK() || systemReducedMotion() ||
        !recommendation || recommendation.href === previousDestination) return;

    void tick().then(() => {
      if (ticket !== passageTicket) return;
      passageFrame = requestAnimationFrame(() => {
        if (ticket !== passageTicket || !motionOK() || systemReducedMotion()) return;
        const card = anchor();
        const rail = card?.parentElement;
        if (!card || !rail || !studyEl?.isConnected) return;
        // The atlas has already recentered after closing the picker. Clip to its real visible width.
        const origin = card.getBoundingClientRect();
        const viewport = rail.getBoundingClientRect();
        const target = studyEl.getBoundingClientRect();
        const left = Math.max(origin.left, viewport.left, target.left + 5);
        const right = Math.min(origin.right, viewport.right, target.right - 5);
        const height = target.top - origin.bottom;
        if (right - left < 16 || height < 7 || height > 36 ||
            target.top < 0 || target.top > window.innerHeight) return;
        passage = {
          id: ticket,
          start: (left + right) / 2 - target.left,
          end: 19,
          width: target.width,
          height,
        };
        passageTimer = setTimeout(() => { if (ticket === passageTicket) passage = undefined; }, 525);
      });
    });
  }

  function selectFilter(filter: LessonFilter) {
    if (filter === statusFilter) return;
    haptic('select');
    statusFilter = filter;
    // Show the matches by default; the student can still fold a group back up.
    expanded = {};
    openBranches = {};
  }

  onMount(async () => {
    const backTo = router.direction === 'back' ? router.savedScroll() : null;
    const [plan, examMap] = await Promise.all([duePlan(), epochExamState()]);
    prog = plan.state;
    due = plan.due;
    next = plan.next;
    exams = examMap;
    initialPeriod = selectedPeriod ?? due[0]?.period ??
      (olymp.activeEpoch?.examStatus === 'ready' ? olymp.activeEpoch.periodId : next?.period) ?? kb.periods[0]?.id;

    // Open the side branch that actually contains the continuing lesson.
    const starter = scopeNext && prog[scopeNext.id]?.at !== undefined ? scopeNext : undefined;
    if (starter) {
      const branch = epochBranches(kb.lessons, starter.period);
      const kind = branch.special.some((l) => l.id === starter.id) ? 'special' :
        branch.culture.some((l) => l.id === starter.id) ? 'culture' : null;
      if (kind) openBranches[`${starter.period}:${kind}`] ??= true;
    }
    loaded = true;
    await tick();
    if (backTo !== null) requestAnimationFrame(() => {
      window.scrollTo(0, backTo);
      restoreEntryFocus();
    });
  });

  const coreLessons = $derived(lessonsInTrack(kb.lessons, 'core'));
  const coreStats = $derived(courseStats(coreLessons, prog));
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

  const atlasEpochs = $derived.by((): CourseAtlasEntry[] => {
    const roadmapById = new Map(olymp.roadmaps.map((epoch) => [epoch.periodId, epoch]));
    // An imported epoch can consist entirely of optional lessons; keep it selectable too.
    return periodsWithLessons.map((period) => {
      const road = roadmapById.get(period.id);
      return {
        id: period.id, short: period.short, range: period.range,
        coreDone: road?.coreDone ?? 0, coreTotal: road?.coreTotal ?? 0,
        extraTotal: road ? 0 : kb.lessons.filter((lesson) => lesson.period === period.id).length,
      };
    });
  });
  const activeAtlasEpoch = $derived(olymp.activeEpoch?.examStatus === 'ready'
    ? olymp.activeEpoch.periodId : next?.period ?? null);

  const scopeAll = $derived(
    selectedPeriod ? kb.lessons.filter((l) => l.period === selectedPeriod) : kb.lessons,
  );
  const scopeStats = $derived(courseStats(scopeAll, prog));
  const filterOptions = $derived([
    { value: 'all', label: 'Все', count: scopeStats.total },
    { value: 'todo', label: 'Не пройдены', count: scopeStats.total - scopeStats.done },
    { value: 'due', label: 'Повторить', count: scopeStats.due },
    { value: 'done', label: 'Пройдены', count: scopeStats.done },
  ] satisfies { value: LessonFilter; label: string; count: number }[]);
  const scopeNext = $derived(
    !selectedPeriod ? next :
      scopeAll.find((l) => prog[l.id]?.at !== undefined && !prog[l.id]?.done) ??
      coreLessons.find((l) => l.period === selectedPeriod && !prog[l.id]?.done) ??
      scopeAll.find((l) => !prog[l.id]?.done),
  );
  const step = $derived(pickStudyFocus({
    reviews: selectedPeriod ? due.filter((l) => l.period === selectedPeriod) : due,
    epoch: selectedPeriod ? olymp.roadmaps.find((r) => r.periodId === selectedPeriod) : olymp.activeEpoch,
    next: scopeNext, phase: olymp.phase, state: prog,
  }));
  const recommendation = $derived.by(() => {
    if (step?.kind === 'exam') return {
      icon: Award, label: 'Рубежный зачёт', title: step.epoch.short,
      detail: 'Основные уроки пройдены. Зачёт необязательный.',
      action: 'К зачёту', href: `/course/exam/${step.epoch.periodId}`,
    };
    if (step?.kind === 'sprint') return {
      icon: Layers, label: 'Перед туром', title: 'Закрепите изученное',
      detail: 'Повторите даты и понятия, не спеша начинать новую тему.',
      action: 'Открыть карточки', href: '/cards',
    };
    if (!step) return null;
    const review = step.kind === 'review';
    const lesson = step.lesson;
    const started = !review && step.opened !== undefined;
    const period = kb.periodById.get(lesson.period)?.short;
    const detail = review
      ? (step.more > 0 ? `Ещё ${pluralN(step.more, WORDS.lesson)} на повторение` : 'Вспомните урок по памяти, затем пройдите проверку')
      : started ? `Открыто ${step.opened} из ${lesson.sections.length} разделов`
        : lesson.minutes ? `${lesson.minutes}\u00a0мин чтения и вопросы` : 'Чтение и вопросы';
    return {
      icon: review ? RotateCcw : Play, label: review ? 'На повторение' : started ? 'Урок начат' : 'Следующий урок',
      title: lesson.title, detail: [period, detail].filter(Boolean).join(' · '),
      action: review ? 'Повторить урок' : started ? 'Продолжить' : 'Начать урок',
      href: `/lesson/${lesson.id}`,
    };
  });

  const filteredIds = $derived(
    new Set(filterLessons(kb.lessons, prog, { period: selectedPeriod, filter: statusFilter }).map((l) => l.id)),
  );

  const scopeDescription = $derived([
    selectedPeriod ? kb.periodById.get(selectedPeriod)?.short : undefined,
    pluralN(filteredIds.size, WORDS.lesson),
  ].filter(Boolean).join(' · '));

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

  const isExpanded = (pid: string) => expanded[pid] ?? (!!selectedPeriod || statusFilter !== 'all' || pid === initialPeriod);
  const toggleGroup = (pid: string) => {
    expanded[pid] = !isExpanded(pid);
  };
  const isBranchOpen = (pid: string, kind: 'special' | 'culture') =>
    openBranches[`${pid}:${kind}`] ?? statusFilter !== 'all';
  const toggleBranch = (pid: string, kind: 'special' | 'culture') => {
    openBranches[`${pid}:${kind}`] = !isBranchOpen(pid, kind);
  };

  const doneIn = (ls: readonly LessonItem[]) => ls.filter((l) => prog[l.id]?.done).length;
  const status = (l: LessonItem) => {
    const s = prog[l.id];
    if (!s?.done) return s?.at !== undefined ? 'начат' : '';
    if (!s.due) return 'выучен';
    return s.due <= Date.now() ? 'пора повторить' : `повтор через ${pluralN(daysUntil(s.due), WORDS.day)}`;
  };

  async function skipEpochExam(periodId: string, shortName: string) {
    const rec = await markEpochExamSkipped(periodId);
    exams = { ...exams, [periodId]: rec };
    toast(`Зачёт «${shortName}» пропущен`);
  }
</script>

<div class="page course" bind:this={pageEl}>
  <PageHeader title="Курс" eyebrow="Подготовка" back="/explore" />

  {#if !kb.lessons.length}
    <EmptyState icon={BookOpen} title="Уроков пока нет" text="Они появятся с обновлением материалов." />
  {:else}
    {#if loaded}
      <CourseAtlas epochs={atlasEpochs} selected={selectedPeriod} active={activeAtlasEpoch}
        courseDone={coreStats.done} courseTotal={coreStats.total} onselect={selectPeriod} />
    {:else}
      <div class="atlas-preview-space" aria-hidden="true"></div>
    {/if}
    <section class="study-block" aria-label="Ближайший шаг" aria-busy={!loaded} bind:this={studyEl}>
      {#if passage}
        {#key passage.id}<AtlasPassage trail={passage} />{/key}
      {/if}
      {#if loaded && recommendation}
        <Card padding="sm" class="course-next">
          <div class="step-top">
            <span class="step-icon"><recommendation.icon size={17} aria-hidden="true" /></span>
            <span class="eyebrow">{recommendation.label}</span>
          </div>
          <h2>{recommendation.title}</h2>
          <p>{recommendation.detail}</p>
          <Button href={recommendation.href} iconRight={ArrowRight}
            onclick={(event) => rememberEntry(event, `step:${recommendation.href}`)}>{recommendation.action}</Button>
        </Card>
      {:else if loaded}
        <p class="course-complete"><CircleCheck size={18} /> Все уроки в этой подборке пройдены.</p>
      {/if}
    </section>

    <button type="button" class="olymp-bar surface" class:active={!!olymp.track} class:setup={!olymp.track}
      class:sprint={olymp.phase === 'sprint'} onclick={openGoalSheet}>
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
          <strong>Цель олимпиады</strong>
        {/if}
      </span>
      <span class="ob-act">{olymp.track ? 'Изм.' : 'Задать'}</span>
    </button>

    <section class="controls" aria-label="Дерево курса">
      <div class="controls-title">
        <h2>Уроки по эпохам</h2>
        <small>{scopeDescription}</small>
      </div>
      <div class="lesson-filters" role="group" aria-label="Статус уроков">
        {#each filterOptions as option (option.value)}
          <button type="button" aria-pressed={statusFilter === option.value} onclick={() => selectFilter(option.value)}>
            <span>{option.label}</span><strong class="num">{option.count}</strong>
          </button>
        {/each}
      </div>
    </section>

    {#if loaded && !groups.length}
      <EmptyState
        icon={BookOpen}
        title="По фильтру уроков нет"
        text={statusFilter === 'due' ? 'В этой подборке сегодня нечего повторять.' : 'Попробуйте выбрать другую эпоху или статус.'}
      >
        <Button variant="secondary" onclick={() => selectFilter('all')}>Показать все уроки</Button>
      </EmptyState>
    {:else if loaded}
      {#each groups as g (g.p.id)}
        {@const open = isExpanded(g.p.id)}
        {@const doneCore = doneIn(g.allCore)}
        {@const doneSpec = doneIn(g.allSpecial)}
        {@const doneCult = doneIn(g.allCulture)}
        {@const examRec = exams[g.p.id]}
        {@const hasBranches = g.special.length > 0 || g.culture.length > 0}
        <section class="group" data-course-period={g.p.id} style:--c={g.p.color}>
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
                <span>Основные: {doneCore} из {g.allCore.length}</span>
                {#if g.allSpecial.length > 0 || g.allCulture.length > 0}
                  <span>+{g.allSpecial.length + g.allCulture.length} в ветках</span>
                {/if}
                <span>{g.p.range}</span>
              </small>
            </span>
            <ChevronDown size={18} class={open ? 'chev open' : 'chev'} />
          </button>
          <ProgressBar value={g.allCore.length ? doneCore / g.allCore.length : 0} color={g.p.color} height={4} />

          {#if open}
            <div class="tree" transition:slide={{ duration: motionOK() ? 220 : 0 }}>
              <!-- Main vertical trunk of the epoch -->
              {#if g.core.length > 0}
                <div class="trunk">
                  {#each g.core as l (l.id)}
                    {@const s = status(l)}
                    {@const isDone = !!prog[l.id]?.done}
                    {@const isStarted = !isDone && prog[l.id]?.at !== undefined}
                    <div class="trunk-row">
                      <span class="node num" class:done={isDone} class:started={isStarted} aria-hidden="true">
                        {#if isDone}<CircleCheck size={14} />{:else}<span class="cn-t">{l.order}</span>{/if}
                      </span>
                      <a class="item surface" href="#/lesson/{l.id}" onclick={(event) => rememberEntry(event, `#/lesson/${l.id}`)}>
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
                          <div class="branch-list" transition:slide={{ duration: motionOK() ? 200 : 0 }}>
                            {#each g.special as l (l.id)}
                              {@const s = status(l)}
                              {@const isDone = !!prog[l.id]?.done}
                              <a class="b-item" href="#/lesson/{l.id}" onclick={(event) => rememberEntry(event, `#/lesson/${l.id}`)}>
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
                          <div class="branch-list" transition:slide={{ duration: motionOK() ? 200 : 0 }}>
                            {#each g.culture as l (l.id)}
                              {@const s = status(l)}
                              {@const isDone = !!prog[l.id]?.done}
                              <a class="b-item" href="#/lesson/{l.id}" onclick={(event) => rememberEntry(event, `#/lesson/${l.id}`)}>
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
                    <a class="ebtn primary" href="#/course/exam/{g.p.id}"
                      onclick={(event) => rememberEntry(event, `#/course/exam/${g.p.id}`)}>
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

    <section class="course-tools" aria-labelledby="course-tools-title">
      <h2 id="course-tools-title">Материалы курса</h2>
      <div class="quick-row">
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
      <p class="muted small note">Основные уроки идут по порядку. Спецтемы и культуру можно открыть отдельно в каждой эпохе.</p>
    </section>
  {/if}
</div>

<style>
  .course { overflow-wrap: anywhere; }
  .atlas-preview-space { min-height: 137px; }
  .study-block { position: relative; margin: var(--sp-2) 0; }
  .study-block[aria-busy='true'] { min-height: 132px; }
  .course :global(.course-next) {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 5px;
  }
  .step-top { display: flex; align-items: center; gap: var(--sp-2); }
  .step-icon {
    width: 24px;
    height: 24px;
    display: grid;
    place-items: center;
    flex: none;
    border-radius: var(--r-sm);
    background: var(--accent-soft);
    color: var(--accent);
  }
  .step-icon :global(svg) { width: 14px; height: 14px; }
  .study-block h2 { font-size: var(--text-lg); text-wrap: pretty; }
  .study-block p:not(.course-complete) { font-size: var(--text-sm); line-height: 1.4; color: var(--ink-2); }
  .course :global(.course-next .btn) {
    max-width: 100%;
    min-height: 44px;
    height: auto;
    white-space: normal;
    padding-block: var(--sp-2);
    font-size: var(--text-sm);
  }
  .course-complete { display: flex; align-items: center; gap: var(--sp-2); color: var(--success); }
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
  .olymp-bar.setup {
    min-height: 44px;
    padding: 4px var(--sp-2);
    margin-bottom: var(--sp-1);
    background: transparent;
    border-color: transparent;
    box-shadow: none;
  }
  .olymp-bar.setup .ob-ico { width: 26px; height: 26px; }
  .olymp-bar.setup .ob-txt strong { font-weight: 550; color: var(--ink-2); }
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
  .small { font-size: var(--text-sm); }
  .controls { container: course-controls / inline-size; display: flex; flex-direction: column; gap: var(--sp-2); margin: var(--sp-3) 0; }
  .controls-title { display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: var(--sp-1) var(--sp-2); }
  .controls-title h2, .course-tools h2 { font-size: var(--text-xl); }
  .controls-title small { font-size: var(--text-sm); color: var(--ink-2); }
  .lesson-filters { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--sp-1); }
  .lesson-filters button {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    justify-items: start;
    align-content: space-between;
    gap: 1px;
    min-height: 54px;
    padding: var(--sp-1) 7px;
    text-align: left;
    border: 1px solid var(--line);
    border-radius: var(--r-sm);
    background: var(--surface);
    color: var(--ink-2);
    font-size: var(--text-2xs);
    line-height: 1.18;
    cursor: pointer;
  }
  .lesson-filters strong { font-size: var(--text-sm); }
  .lesson-filters button[aria-pressed='true'] {
    background: var(--accent-soft);
    color: var(--accent);
    border-color: var(--accent);
    font-weight: 650;
  }
  .course-tools { margin-top: var(--sp-6); display: grid; gap: var(--sp-2); }
  .quick-row { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--sp-2); }
  .tool-link {
    display: flex;
    align-items: center;
    gap: var(--sp-1);
    min-height: 44px;
    padding: var(--sp-1) var(--sp-2);
    border-radius: var(--r-md);
    border: 1px solid var(--line);
    color: var(--ink);
    font-size: var(--text-xs);
    font-weight: 650;
    text-decoration: none;
  }
  .tool-link :global(svg) { flex: none; }
  .tool-link :global(.gold-ico) { color: var(--accent); }
  .tool-link :global(svg:last-child) { margin-left: auto; }
  @container course-controls (max-width: 20rem) {
    .lesson-filters { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .lesson-filters button { grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: var(--sp-1); min-height: 44px; }
  }
  @media (min-width: 550px) {
    .quick-row { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  }

  .group { margin-top: var(--sp-4); }
  .group-head {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    width: 100%;
    padding: 6px 2px var(--sp-2);
    min-height: 44px;
    border: 0;
    background: none;
    color: var(--ink);
    text-align: left;
    cursor: pointer;
  }
  .dot { width: 10px; height: 10px; flex: none; border-radius: 50%; background: var(--c); }
  .g-title { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
  .g-title strong { font-family: var(--font-display); font-size: var(--text-xl); line-height: 1.15; }
  .g-title small { display: flex; flex-wrap: wrap; gap: 0 var(--sp-2); font-size: var(--text-xs); }
  .course :global(.chev) { flex: none; color: var(--ink-3); transition: transform var(--dur-2) var(--ease-out); }
  .course :global(.chev.open) { transform: rotate(180deg); }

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
    min-height: 44px;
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
    min-height: 44px;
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
  .exam-txt { display: flex; flex-direction: column; gap: 2px; min-width: min(100%, 150px); font-size: var(--text-sm); }
  .exam-txt small { font-size: var(--text-xs); line-height: 1.35; }
  .ok-t { color: var(--success); font-weight: 650; }
  .exam-btns { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  .ebtn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 6px 12px;
    min-height: 44px;
    max-width: 100%;
    border-radius: var(--r-md);
    font: inherit;
    font-size: var(--text-xs);
    font-weight: 700;
    text-decoration: none;
    cursor: pointer;
    white-space: normal;
  }
  .ebtn.primary { border: 0; background: var(--c); color: #fff; }
  .ebtn.ghost { border: 1px solid var(--line); background: var(--surface); color: var(--ink-2); }

  @media (max-width: 399px) {
    .item { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--sp-1); }
    .b-item { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--sp-1) var(--sp-2); }
    .b-item .dur { grid-column: 2; }
  }
  .note { margin-top: var(--sp-2); line-height: 1.5; }
</style>
