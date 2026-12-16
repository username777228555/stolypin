<script lang="ts">
  /**
   * A lesson of the «Курс», read step by step: goals → warm-up guesses (not scored) → sections one at a time,
   * each closed by a comprehension question → «Вспомните урок» (write it down from memory with the text hidden,
   * then check against the lesson's points, RecallStep) → historians' views and the summary → «Даты урока»
   * (DatesPage) → «Проверка» (the lesson's quiz, src=lesson). A due review starts with the recall again.
   * Links `[[id]]` open the entity sheet; pictures of the works, events and people a section mentions stand in its
   * text after the paragraph that names them (LessonFigures).
   * Answers go to the knowledge map. The pass is kept (lessonSession):
   * leaving for «Даты урока» or a card and coming back restores the answers, the sections opened and the step.
   */
  import { onMount, tick } from 'svelte';
  import { fade, fly } from 'svelte/transition';
  import { Clock, Target, ArrowDown, ArrowLeft, ArrowRight, ListChecks, RotateCcw, CircleCheck, Lightbulb, Brain, CalendarClock, Check, CircleHelp as HelpCircle, BookOpen, ListTree, ChevronDown, ScrollText, Scale, Quote, Layers, Award, Compass, Swords, Crosshair, UserSearch, Crown, Library, GitFork } from '@lucide/svelte';
  import PageHeader from '$lib/design/components/PageHeader.svelte';
  import Card from '$lib/design/components/Card.svelte';
  import IconButton from '$lib/design/components/IconButton.svelte';
  import Button from '$lib/design/components/Button.svelte';
  import Badge from '$lib/design/components/Badge.svelte';
  import ProgressBar from '$lib/design/components/ProgressBar.svelte';
  import EmptyState from '$lib/design/components/EmptyState.svelte';
  import EntityPreview from '$lib/components/EntityPreview.svelte';
  import QuestionImage from '$lib/components/questions/QuestionImage.svelte';
  import { QUESTION_COMPONENTS } from '$lib/components/questions/registry';
  import type { Question } from '$lib/core/content/schema';
  import { kb } from '$lib/core/content/kb.svelte';
  import { db, type BookMeta } from '$lib/core/db';
  import { coreBooksFor, guideFor } from '$lib/core/guides';
  import { router, navigate } from '$lib/core/router.svelte';
  import { motionOK } from '$lib/core/settings.svelte';
  import { leaveFrom } from '$lib/core/return-point.svelte';
  import { openSheet } from '$lib/core/ui.svelte';
  import { logAnswer, skillOf } from '$lib/core/mastery';
  import { richText } from '$lib/core/utils/text';
  import { pluralN, WORDS } from '$lib/core/utils/format';
  import { noteAnswer } from '$lib/modules/quiz/mistakes';
  import { courseState, daysUntil, lessonAt, lessonRecalled, lessonSession, saveLessonSession, type LessonState } from './progress';
  import { lessonBlockSummary } from './filter';
  import { adjacentInTrack, lessonTrack, lessonsInTrack, TRACK_BY_ID } from './tracks';
  import { lessonPersonIds } from './lesson-quiz';
  import { buildLessonGamePools, GAME_MIN, lessonGameSummary, mapsForLesson } from './lesson-links';
  import { matchShelfBook, recommendationsForLesson } from './lesson-reading';
  import { HISTORICAL_MAPS } from '$lib/modules/maps/atlas';
  import RecallStep from './RecallStep.svelte';
  import { lessonDates } from './dates';
  import type { RecallAttempt } from './recall';
  import { lessonFigures, lessonHtml, lessonInline, paragraphs } from './text';
  import LessonFigures from './LessonFigures.svelte';
  import LessonBlock from './blocks/LessonBlock.svelte';
  import type { LessonBlock as Block } from '$lib/core/content/schema';

  const lesson = kb.lessons.find((l) => l.id === router.params.id);
  /** Pictures of the lesson: `[section][paragraph]`. */
  const figures = lesson ? lessonFigures(lesson.sections) : [];
  const period = lesson ? kb.periodById.get(lesson.period) : undefined;
  const track = lesson ? lessonTrack(lesson) : 'core';
  const trackMeta = TRACK_BY_ID[track];
  const adj = lesson ? adjacentInTrack(kb.lessons, lesson.id) : {};
  const blockSum = lesson ? lessonBlockSummary(lesson) : null;
  const personCount = lesson ? lessonPersonIds(lesson).filter((id) => kb.get(id)?.kind === 'person').length : 0;
  const lessonMaps = lesson ? mapsForLesson(lesson, HISTORICAL_MAPS) : [];
  const lessonGames = lesson ? lessonGameSummary(buildLessonGamePools(lesson, kb)) : { chronology: 0, sniper: 0, whoami: 0, reign: 0 };
  const hasLessonGames =
    lessonGames.chronology >= GAME_MIN.chronology ||
    lessonGames.sniper >= GAME_MIN.sniper ||
    lessonGames.whoami >= GAME_MIN.whoami ||
    lessonGames.reign >= GAME_MIN.reign;
  function goPracticum(href: string) {
    if (lesson) leaveFrom(lesson.title);
    navigate(href);
  }
  /** True when this is the final core lesson of its epoch — offer optional Epoch Exam in the practicum. */
  const isLastCoreInPeriod = (() => {
    if (!lesson || track !== 'core') return false;
    const periodCore = lessonsInTrack(kb.lessons, 'core').filter((l) => l.period === lesson.period);
    return periodCore.length > 0 && periodCore[periodCore.length - 1]!.id === lesson.id;
  })();
  const firstSecWith = (types: readonly Block['type'][]) =>
    lesson ? lesson.sections.findIndex((s) => s.blocks?.some((b) => types.includes(b.type))) : -1;
  const firstDocSec = firstSecWith(['document']);
  const firstDebateSec = firstSecWith(['debate']);
  const firstEssaySec = firstSecWith(['argument', 'essay-builder', 'essay']);
  const firstMapSec = firstSecWith(['map']);
  const firstDecisionSec = firstSecWith(['decision']);
  let tocOpen = $state(false);
  let shelfBooks = $state<BookMeta[]>([]);
  const readingList = $derived(
    lesson
      ? recommendationsForLesson({
          lesson,
          coreBooks: coreBooksFor(lesson.period),
          guideRead: guideFor(lesson.period).read,
          catalogSources: kb.sources,
          shelfBooks,
        })
      : [],
  );

  /** Deterministic project ID matching `extractDocumentProjects` (`lessonId:s{sec}:doc{docIdx}`). */
  function docProjectIdFor(sec: { blocks?: Block[] }, sectionIndex: number, blockIndex: number): string | undefined {
    if (!lesson) return undefined;
    const blocks = sec.blocks ?? [];
    if (blocks[blockIndex]?.type !== 'document') return undefined;
    let docIdx = 0;
    for (let idx = 0; idx < blockIndex; idx++) {
      if (blocks[idx]?.type === 'document') docIdx++;
    }
    return `${lesson.id}:s${sectionIndex}:doc${docIdx}`;
  }

  const SCALES = [0.9, 1, 1.1, 1.22, 1.34] as const;
  let scaleIdx = $state(1);
  try {
    const raw = localStorage.getItem('stolypin-lesson-scale');
    if (raw !== null) {
      const saved = Number(raw);
      if (Number.isInteger(saved) && saved >= 0 && saved < SCALES.length) scaleIdx = saved;
    }
  } catch {
    /* private mode */
  }
  const textScale = $derived(SCALES[scaleIdx] ?? 1);
  let toolbarHeight = $state(0);
  function bumpScale(delta: number) {
    const nextIdx = Math.max(0, Math.min(SCALES.length - 1, scaleIdx + delta));
    if (nextIdx === scaleIdx) return;
    scaleIdx = nextIdx;
    try {
      localStorage.setItem('stolypin-lesson-scale', String(scaleIdx));
    } catch {
      /* ignore */
    }
  }
  let st = $state<LessonState | undefined>();
  /** Sections shown so far (0 — intro and warm-up). */
  let shown = $state(0);
  /** Scores of answered questions by key: `w0` warm-up, `s2-0` check 0 of section 2. */
  let scores = $state<Record<string, number>>({});
  /** Answers restored from an earlier visit: the question shows the right answer, so say how it went. */
  let restored = $state(new Set<string>());
  let loaded = $state(false);

  const total = $derived(lesson?.sections.length ?? 0);
  const readAll = $derived(shown >= total);
  /** read → recall (text hidden) → final (summary, dates, check). */
  let phase = $state<'read' | 'recall' | 'final'>('read');
  let reviewing = $state(false);
  let recalled = $state<RecallAttempt | null>(null);

  onMount(async () => {
    if (!lesson) return;
    // Back from a link (an entity card, «Даты урока»): the very spot that was being read, once the text is laid out.
    const backTo = router.direction === 'back' ? router.savedScroll() : null;
    st = (await courseState())[lesson.id];
    shelfBooks = await db.books.toArray().catch(() => []);
    const s = await lessonSession(lesson.id);
    if (s) {
      shown = Math.min(s.shown, total);
      phase = s.phase;
      reviewing = !!s.review;
      scores = s.scores;
      restored = new Set(Object.keys(s.scores));
      recalled = s.recalled ?? null;
    } else if (st?.at && !st.done) shown = Math.min(st.at, total);
    const reqSecRaw = router.query.get('sec');
    const reqSec = reqSecRaw !== null ? Number(reqSecRaw) : NaN;
    if (Number.isInteger(reqSec) && reqSec >= 0 && reqSec < total) {
      shown = Math.max(shown, reqSec + 1);
      phase = 'read';
    }
    loaded = true;
    // Back where the student was: requested section, saved scroll, last section opened, or final steps.
    await tick();
    if (Number.isInteger(reqSec) && reqSec >= 0 && reqSec < total) {
      scrollToSection(`sec-${reqSec}`);
      return;
    }
    if (backTo !== null) return void requestAnimationFrame(() => window.scrollTo(0, backTo));
    if (phase === 'final') scrollToSection('final');
    else if (phase === 'read' && shown > 0) scrollToSection(`sec-${shown - 1}`);
  });

  // Every change of the pass is saved, so a visit elsewhere does not wipe the answers.
  $effect(() => {
    if (!loaded || !lesson) return;
    // Spread reads every key, so a new answer re-runs this; IndexedDB needs plain objects, not state proxies.
    const snap = { shown, phase, review: reviewing, scores: { ...scores }, recalled: recalled ? $state.snapshot(recalled) : undefined, ts: Date.now() };
    void saveLessonSession(lesson.id, snap);
  });
  /** A forgotten point's section, shown under the checklist. */
  let reread = $state<number | null>(null);
  const hasDates = $derived(!!lesson && lessonDates(lesson).length > 0);
  const due = $derived(!!st?.done && !!st.due && st.due <= Date.now());

  function startRecall(review: boolean) {
    reviewing = review;
    reread = null;
    phase = 'recall';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  async function recallDone(a: RecallAttempt) {
    recalled = a;
    reread = null;
    if (lesson) await lessonRecalled(lesson.id, a.total ? a.got.length / a.total : 0);
    phase = 'final';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  const sectionDone = (i: number) => (lesson?.sections[i]?.check ?? []).every((_, k) => scores[`s${i}-${k}`] !== undefined);

  function answer(key: string, q: Question, score: number) {
    scores[key] = score;
    if (key.startsWith('w') || !lesson) return;
    void noteAnswer(q, score >= 0.999);
    logAnswer({ period: lesson.period, skill: skillOf(q), type: q.type, score, src: `lesson:${lesson.id}` });
  }

  // Keep the new heading visible and focusable beneath the reading controls.
  function scrollToSection(id: string, interactive = false) {
    const target = document.getElementById(id);
    if (!target) return;
    if (interactive) target.querySelector('h2')?.focus({ preventScroll: true });
    // Distant jumps should not pan through unread sections and their lazy illustrations.
    const nearby = Math.abs(target.getBoundingClientRect().top) <= window.innerHeight;
    target.scrollIntoView({ behavior: interactive && nearby && motionOK() ? 'smooth' : 'auto', block: 'start' });
  }

  async function next() {
    if (!lesson) return;
    shown++;
    void lessonAt(lesson.id, shown);
    await tick();
    scrollToSection(`sec-${shown - 1}`, true);
  }

  function openEntity(id: string) {
    if (lesson) openSheet({ component: EntityPreview, props: { id, from: lesson.title } });
  }
  function openRef(ev: MouseEvent) {
    const id = (ev.target as HTMLElement).closest<HTMLElement>('[data-ref]')?.dataset.ref;
    if (!id) return;
    ev.preventDefault();
    openEntity(id);
  }
  async function jumpToSection(i: number) {
    if (!lesson || i < 0 || i >= total) return;
    phase = 'read';
    if (shown <= i) {
      shown = i + 1;
      void lessonAt(lesson.id, shown);
    }
    tocOpen = false;
    await tick();
    scrollToSection(`sec-${i}`, true);
  }

  async function jumpToLiterature() {
    if (!lesson) return;
    shown = total;
    phase = 'final';
    tocOpen = false;
    await tick();
    scrollToSection('sec-lit', true);
  }

  const check = () => lesson && navigate(`/quiz/run?src=lesson&id=${lesson.id}`);
</script>

<!-- A section text with its pictures after the paragraphs that mention them, and its blocks (after paragraph `at`, else at the end). -->
{#snippet body(sec: { text: string; blocks?: Block[] }, i: number)}
  {@const paras = paragraphs(sec.text)}
  <div class="text">
    {#each paras as para, k (k)}
      {@html lessonHtml(para)}
      {#if figures[i]?.[k]?.length}<LessonFigures figs={figures[i]![k]!} onopen={openEntity} />{/if}
      {#each sec.blocks ?? [] as b, n (n)}{#if (b.at ?? paras.length) === k + 1}<LessonBlock {b} docProjectId={docProjectIdFor(sec, i, n)} lessonTitle={lesson?.title} />{/if}{/each}
    {/each}
  </div>
{/snippet}

<!-- `seen`: the question's picture already stands in the section just above it. -->
{#snippet ask(key: string, q: Question, seen = false)}
  {@const QC = QUESTION_COMPONENTS[q.type]}
  {@const done = scores[key] !== undefined}
  {@const img = seen ? undefined : kb.questionImage(q)}
  <div class="ask">
    <p class="ask-q">{q.prompt}</p>
    {#if img}<QuestionImage src={img} />{/if}
    {#if q.excerpt}<blockquote>{q.excerpt}</blockquote>{/if}
    {#if done && restored.has(key)}
      <p class="was" class:ok={scores[key]! >= 0.999}>{scores[key]! >= 0.999 ? 'Вы ответили верно' : 'Вы ответили неверно — верный ответ отмечен'}</p>
    {/if}
    <QC {q} revealed={done} onsubmit={(s: number) => answer(key, q, s)} />
    {#if done && q.explain}<div class="rich exp" in:fly={{ y: 8, duration: 200 }}>{@html richText(q.explain)}</div>{/if}
  </div>
{/snippet}

<div
  class="page lesson"
  style:--c={period?.color ?? 'var(--accent)'}
  style:--lesson-scale={textScale}
  style:--reader-bar-height={toolbarHeight ? `${toolbarHeight}px` : undefined}
>
  {#if !lesson}
    <PageHeader title="Урок" back="/course" />
    <EmptyState title="Урок не найден" text="Возможно, он был в пакете, который сейчас выключен."><Button href="/course">К курсу</Button></EmptyState>
  {:else}
    <div class="reader-toolbar" role="group" aria-label="Панель урока" bind:offsetHeight={toolbarHeight}>
      <IconButton icon={ArrowLeft} label="Назад" variant="surface" size={44} onclick={() => router.back('/course')} />
      <div class="reading-progress">
        <div class="reading-caption" aria-hidden="true">
          <span>Разделы</span>
          <strong class="num">{shown} из {total}</strong>
        </div>
        <ProgressBar value={total ? shown / total : 0} height={5} label={`Открыто разделов: ${shown} из ${total}`} />
      </div>
      <div class="font-ctl" role="group" aria-label="Размер текста урока">
        <button type="button" class="fbtn" aria-label="Уменьшить шрифт" disabled={scaleIdx === 0} onclick={() => bumpScale(-1)}>А−</button>
        <button type="button" class="fbtn" aria-label="Увеличить шрифт" disabled={scaleIdx === SCALES.length - 1} onclick={() => bumpScale(1)}>А+</button>
      </div>
    </div>

    <header class="lesson-masthead" class:long={lesson.title.length > 58}>
      <p class="eyebrow">{period?.short ?? 'Курс'} · Урок {lesson.order}</p>
      <h1>{lesson.title}</h1>
    </header>

    {#if loaded}
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
      <div class="body" onclick={openRef}>
        <Card padding="md">
          <div class="row meta">
            {#if lesson.minutes}<span class="row muted"><Clock size={15} /> {lesson.minutes} мин</span>{/if}
            <span class="row muted"><ListChecks size={15} /> {pluralN(lesson.quiz.length, WORDS.question)} в проверке</span>
            {#if track !== 'core'}<Badge tone="neutral">{trackMeta.title}</Badge>{/if}
            {#if st?.done}<Badge tone="success">пройден</Badge>{/if}
          </div>
          {#if lesson.question}
            <div class="cq"><span class="eyebrow"><HelpCircle size={14} /> Главный вопрос урока</span><p>{@html lessonInline(lesson.question)}</p></div>
          {/if}
          <p class="goals-t"><Target size={16} /> После урока вы сможете</p>
          <ul class="goals">{#each lesson.goals as g (g)}<li>{g}</li>{/each}</ul>
          {#if st?.done && phase !== 'recall'}
            <p class="muted small">{st.due ? (due ? 'Пора повторить: сначала вспомните урок по памяти, потом проверка.' : `Повторение через ${pluralN(daysUntil(st.due), WORDS.day)}.`) : 'Все повторения пройдены.'}</p>
            <div class="row acts">
              <Button size="sm" icon={due ? Brain : RotateCcw} onclick={() => (due ? startRecall(true) : check())}>{due ? 'Начать повторение' : 'Пройти проверку'}</Button>
              {#if !due}<Button size="sm" variant="secondary" icon={Brain} onclick={() => startRecall(true)}>Вспомнить по памяти</Button>{/if}
              {#if shown < total}<Button size="sm" variant="secondary" onclick={() => { shown = total; phase = 'final'; }}>Открыть текст</Button>{/if}
            </div>
          {/if}
        </Card>

        {#if lesson.sections.length > 1}
          <details class="toc surface" bind:open={tocOpen}>
            <summary>
              <ListTree size={16} class="toc-ico" />
              <strong class="grow">Содержание урока</strong>
              <span class="muted num dur">{pluralN(lesson.sections.length, WORDS.section)}</span>
              <ChevronDown size={16} class="toc-chev" />
            </summary>
            <div class="toc-body">
              {#if (blockSum && blockSum.total > 0) || lesson.literature?.length}
                <div class="toc-jumps">
                  {#if firstMapSec >= 0 && blockSum?.maps}
                    <button type="button" class="tjump" onclick={() => jumpToSection(firstMapSec)}>
                      <Compass size={13} /> {pluralN(blockSum.maps, WORDS.map)}
                    </button>
                  {/if}
                  {#if firstDecisionSec >= 0 && blockSum?.decisions}
                    <button type="button" class="tjump" onclick={() => jumpToSection(firstDecisionSec)}>
                      <GitFork size={13} /> {pluralN(blockSum.decisions, WORDS.decision)}
                    </button>
                  {/if}
                  {#if firstDocSec >= 0 && blockSum?.documents}
                    <button type="button" class="tjump" onclick={() => jumpToSection(firstDocSec)}>
                      <ScrollText size={13} /> {pluralN(blockSum.documents, WORDS.document)}
                    </button>
                  {/if}
                  {#if firstDebateSec >= 0 && blockSum?.debates}
                    <button type="button" class="tjump" onclick={() => jumpToSection(firstDebateSec)}>
                      <Scale size={13} /> {pluralN(blockSum.debates, WORDS.debate)}
                    </button>
                  {/if}
                  {#if firstEssaySec >= 0}
                    <button type="button" class="tjump" onclick={() => jumpToSection(firstEssaySec)}>
                      <Quote size={13} /> Разбор эссе
                    </button>
                  {/if}
                  {#if lesson.literature?.length}
                    <button type="button" class="tjump" onclick={jumpToLiterature}>
                      <BookOpen size={13} /> Литература
                    </button>
                  {/if}
                </div>
              {/if}
              <ol class="toc-list">
                {#each lesson.sections as sec, i (i)}
                  {@const hasMap = sec.blocks?.some((b) => b.type === 'map')}
                  {@const hasDec = sec.blocks?.some((b) => b.type === 'decision')}
                  {@const hasDoc = sec.blocks?.some((b) => b.type === 'document')}
                  {@const hasDeb = sec.blocks?.some((b) => b.type === 'debate')}
                  {@const hasEssay = sec.blocks?.some((b) => b.type === 'argument' || b.type === 'essay-builder' || b.type === 'essay')}
                  {@const hasCompare = sec.blocks?.some((b) => b.type === 'system' || b.type === 'source-compare')}
                  <li>
                    <button type="button" class="toc-item" class:opened={i < shown} onclick={() => jumpToSection(i)}>
                      <span class="toc-n num"><span class="cn-t">{i + 1}</span></span>
                      <span class="grow">{sec.title}</span>
                      {#if hasMap || hasDec || hasDoc || hasDeb || hasEssay || hasCompare}
                        <span class="toc-tags">
                          {#if hasMap}<span>карта</span>{/if}
                          {#if hasDec}<span>развилка</span>{/if}
                          {#if hasDoc}<span>док.</span>{/if}
                          {#if hasDeb}<span>спор</span>{/if}
                          {#if hasEssay}<span>эссе</span>{/if}
                          {#if hasCompare}<span>разбор</span>{/if}
                        </span>
                      {/if}
                    </button>
                  </li>
                {/each}
              </ol>
            </div>
          </details>
        {/if}

        {#if phase === 'recall'}
          <RecallStep {lesson} review={reviewing} ondone={recallDone} onreread={(n) => (reread = n)} />
          {#if reread}
            {@const sec = lesson.sections[reread - 1]}
            {#if sec}
              <section class="sec reread" in:fly={{ y: 10, duration: 200 }}>
                <h2 class="h"><span class="num n">{reread}</span>{sec.title}</h2>
                {@render body(sec, reread - 1)}
              </section>
            {/if}
          {/if}
        {/if}
        <!-- Hidden, not removed, while recalling: the answered questions keep the student's own choices. -->
        <div class="read" hidden={phase === 'recall'}>
        {#if shown === 0 && !st?.done}
          {#if lesson.warmup?.length}
            <section class="warm">
              <h2 class="h"><Lightbulb size={18} /> Сначала попробуйте ответить</h2>
              <p class="muted small">Наугад — это нормально: ответ будет в тексте. Догадка заставляет внимательнее читать, баллы за неё не ставятся.</p>
              {#each lesson.warmup as q, k (k)}{@render ask(`w${k}`, q)}{/each}
            </section>
          {/if}
          <Button full size="lg" icon={ArrowDown} onclick={next}>Читать урок</Button>
        {/if}

        {#each lesson.sections.slice(0, shown) as sec, i (i)}
          <!-- Fade in without moving the heading that the reading toolbar scrolls to. -->
          <section class="sec" id="sec-{i}" in:fade={{ duration: motionOK() ? 220 : 0 }}>
            <h2 class="h" tabindex="-1"><span class="num n">{i + 1}</span>{sec.title}</h2>
            {@render body(sec, i)}
            {#each sec.check ?? [] as q, k (k)}
              <div class="check">
                <span class="eyebrow">Проверьте себя</span>
                {@render ask(`s${i}-${k}`, q, figures[i]?.flat().some((f) => f.id === q.figure))}
              </div>
            {/each}
            {#if i === shown - 1 && !readAll}
              <Button full disabled={!sectionDone(i)} icon={ArrowDown} onclick={next}>{sectionDone(i) ? 'Дальше' : 'Ответьте, чтобы идти дальше'}</Button>
            {/if}
          </section>
        {/each}

        {#if readAll && phase === 'read' && !st?.done}
          <Card tone="gold" padding="md">
            <strong class="row step-h"><Brain size={18} /> Теперь — вспомнить</strong>
            <p class="muted small">Текст прочитан. Самое важное впереди: закройте его и напишите по памяти всё, что запомнили, а потом сверьтесь с пунктами урока. Пересказ по памяти запоминается в разы лучше перечитывания.</p>
            <Button full icon={Brain} onclick={() => startRecall(false)}>Вспомнить урок по памяти</Button>
            <button type="button" class="skip" onclick={() => (phase = 'final')}>Пропустить</button>
          </Card>
        {/if}

        {#if readAll && (phase === 'final' || (st?.done && phase === 'read'))}
          {#if lesson.views?.length}
            <section class="sec">
              <h2 class="h">Точки зрения историков</h2>
              <div class="stack views">
                {#each lesson.views as v (v.who)}
                  <div class="view surface">
                    {#if v.person && kb.get(v.person)}<a class="ref who" href="#/entity/{v.person}" data-ref={v.person}>{v.who}</a>{:else}<strong class="who">{v.who}</strong>{/if}
                    <span>{v.view}</span>
                  </div>
                {/each}
              </div>
            </section>
          {/if}
          <section class="sec">
            <h2 class="h"><CircleCheck size={18} /> Главное</h2>
            <ul class="sum">{#each lesson.summary as s (s)}<li>{s}</li>{/each}</ul>
          </section>
          {#if lesson.literature?.length}
            <section class="sec" id="sec-lit">
              <h2 class="h" tabindex="-1"><BookOpen size={18} /> Литература для эссе</h2>
              <p class="muted small">На эти работы можно ссылаться в эссе: фамилия с инициалами и название — как здесь.</p>
              <ul class="lit">
                {#each lesson.literature as w (w.who + w.work)}
                  {@const onShelf = matchShelfBook(w, shelfBooks)}
                  <li>
                    <strong>{w.who}</strong> «{w.work}»{#if w.year} ({w.year}){/if}{#if w.note}<span class="muted"> — {w.note}</span>{/if}
                    {#if onShelf}
                      <button type="button" class="shelf-chip" onclick={() => goPracticum(`/read/${onShelf.id}`)}>
                        <BookOpen size={12} /> Читать в Библиотеке
                      </button>
                    {/if}
                  </li>
                {/each}
              </ul>
            </section>
          {/if}
          {#if readingList.length}
            <section class="sec" id="sec-reading">
              <h2 class="h"><Library size={18} /> Что почитать из монографий</h2>
              <p class="muted small">Книги и главы для углубления по этой теме. Если файл загружен в Библиотеку, он откроется прямо отсюда.</p>
              <div class="read-cards">
                {#each readingList as r (r.who + r.work)}
                  <div class="read-card surface">
                    <div class="rc-body">
                      <strong>{#if r.who}{r.who} · {/if}«{r.work}»</strong>
                      {#if r.chapters}<span class="rc-ch">{r.chapters}</span>{/if}
                      <small class="muted">{r.why}</small>
                    </div>
                    {#if r.bookId}
                      <button type="button" class="rc-open" onclick={() => goPracticum(`/read/${r.bookId}`)}>
                        <BookOpen size={13} />
                        <span>Читать{#if r.bookProgress && r.bookProgress > 0.01} · {Math.round(r.bookProgress * 100)}%{/if}</span>
                        <ArrowRight size={13} />
                      </button>
                    {/if}
                  </div>
                {/each}
              </div>
              <div class="lib-acts">
                <button type="button" class="lib-go" onclick={() => goPracticum('/library')}>
                  <Library size={14} /> Открыть Библиотеку <ArrowRight size={14} />
                </button>
                <button type="button" class="lib-go ghost" onclick={() => goPracticum('/reading')}>
                  <BookOpen size={14} /> Весь список книг
                </button>
              </div>
            </section>
          {/if}
        {/if}
        </div>

        {#if phase === 'final'}
          <div id="final" class="final">
          <Card tone="gold" padding="md">
            <strong>Закрепление</strong>
            <ol class="steps">
              <li class:done={!!recalled}>
                <span class="si">{#if recalled}<Check size={16} />{:else}<Brain size={16} />{/if}</span>
                <span class="grow">{#if recalled}Вспомнили {recalled.got.length} из {recalled.total}{:else}<button type="button" class="lnk" onclick={() => startRecall(!!st?.done)}>Вспомнить урок по памяти</button>{/if}</span>
              </li>
              {#if hasDates}
                <li class:done={!!st?.dates}>
                  <span class="si">{#if st?.dates}<Check size={16} />{:else}<CalendarClock size={16} />{/if}</span>
                  <span class="grow"><button type="button" class="lnk" onclick={() => navigate(`/lesson/${lesson.id}/dates`)}>Даты урока</button><small class="muted"> — лента и короткая тренировка: соединить с годами, расставить по порядку, написать по памяти; затем даты уходят в «Карточки»</small></span>
                </li>
              {/if}
              <li>
                <span class="si"><ListChecks size={16} /></span>
                <span class="grow">Проверка: {pluralN(lesson.quiz.length, WORDS.question)}{personCount > 0 ? ' + личности урока' : ''} без текста перед глазами; вернётся через 2, 7 и 21 день</span>
              </li>
            </ol>
            {#if hasDates && !st?.dates}
              <Button full icon={CalendarClock} onclick={() => navigate(`/lesson/${lesson.id}/dates`)}>Даты урока</Button>
              <Button full variant="secondary" icon={ListChecks} onclick={check}>Сразу к проверке</Button>
            {:else}
              <Button full icon={ListChecks} onclick={check}>{st?.done ? 'Пройти проверку' : 'Начать проверку'}</Button>
            {/if}
          </Card>

          {#if (blockSum?.documents ?? 0) > 0 || (blockSum?.debates ?? 0) > 0 || lessonMaps.length > 0 || hasLessonGames || isLastCoreInPeriod}
            <section class="practicum surface" aria-label="Практикум урока">
              <div class="pr-head">
                <span class="eyebrow">Практикум урока</span>
                <p class="muted small">Закрепите тему на картах, документах, спорах историков и играх — вернуться сюда можно кнопкой «← К уроку».</p>
              </div>
              <div class="pr-grid">
                {#if lessonMaps.length > 0}
                  <button type="button" class="pr-link" onclick={() => goPracticum(`/maps?lesson=${encodeURIComponent(lesson.id)}&mode=atlas`)}>
                    <span class="pr-ico"><Compass size={16} /></span>
                    <span class="pr-txt">
                      <strong>Карты урока</strong>
                      <small class="muted">{pluralN(lessonMaps.length, WORDS.map)} · {lessonMaps.slice(0, 2).map((m) => m.shortTitle).join(', ')}</small>
                    </span>
                    <ArrowRight size={15} class="pr-arr" />
                  </button>
                {/if}
                {#if (blockSum?.documents ?? 0) > 0}
                  <button type="button" class="pr-link" onclick={() => goPracticum(`/course/projects?lesson=${encodeURIComponent(lesson.id)}`)}>
                    <span class="pr-ico"><ScrollText size={16} /></span>
                    <span class="pr-txt">
                      <strong>Документы урока</strong>
                      <small class="muted">{pluralN(blockSum?.documents ?? 0, WORDS.document)} · формат ВсОШ (50 б.)</small>
                    </span>
                    <ArrowRight size={15} class="pr-arr" />
                  </button>
                {/if}
                {#if (blockSum?.debates ?? 0) > 0}
                  <button type="button" class="pr-link" onclick={() => goPracticum(`/course/debates?period=${encodeURIComponent(lesson.period)}`)}>
                    <span class="pr-ico"><Scale size={16} /></span>
                    <span class="pr-txt">
                      <strong>Споры историков эпохи</strong>
                      <small class="muted">Историография и аргументы для эссе</small>
                    </span>
                    <ArrowRight size={15} class="pr-arr" />
                  </button>
                {/if}
                <button type="button" class="pr-link" onclick={() => goPracticum('/cards')}>
                  <span class="pr-ico"><Layers size={16} /></span>
                  <span class="pr-txt">
                    <strong>Карточки на повторение</strong>
                    <small class="muted">Даты и термины по интервалам FSRS</small>
                  </span>
                  <ArrowRight size={15} class="pr-arr" />
                </button>
                {#if isLastCoreInPeriod && period}
                  <button type="button" class="pr-link exam" onclick={() => goPracticum(`/course/exam/${lesson.period}`)}>
                    <span class="pr-ico"><Award size={16} /></span>
                    <span class="pr-txt">
                      <strong>Рубежный зачёт: {period.short}</strong>
                      <small class="muted">Свежие вопросы без повторов · можно пропустить</small>
                    </span>
                    <ArrowRight size={15} class="pr-arr" />
                  </button>
                {/if}
              </div>

              {#if hasLessonGames}
                <div class="pr-games">
                  <span class="eyebrow pr-games-lbl">Закрепить урок в играх</span>
                  <div class="pr-games-grid">
                    {#if lessonGames.chronology >= GAME_MIN.chronology}
                      <button type="button" class="gpill" onclick={() => goPracticum(`/games/chronology?lesson=${encodeURIComponent(lesson.id)}`)}>
                        <Swords size={14} /> <span>Хронология</span>
                      </button>
                    {/if}
                    {#if lessonGames.sniper >= GAME_MIN.sniper}
                      <button type="button" class="gpill" onclick={() => goPracticum(`/games/sniper?lesson=${encodeURIComponent(lesson.id)}`)}>
                        <Crosshair size={14} /> <span>Год-снайпер</span>
                      </button>
                    {/if}
                    {#if lessonGames.whoami >= GAME_MIN.whoami}
                      <button type="button" class="gpill" onclick={() => goPracticum(`/games/whoami?lesson=${encodeURIComponent(lesson.id)}`)}>
                        <UserSearch size={14} /> <span>Кто я?</span>
                      </button>
                    {/if}
                    {#if lessonGames.reign >= GAME_MIN.reign}
                      <button type="button" class="gpill" onclick={() => goPracticum(`/games/reign?lesson=${encodeURIComponent(lesson.id)}`)}>
                        <Crown size={14} /> <span>При ком?</span>
                      </button>
                    {/if}
                  </div>
                </div>
              {/if}
            </section>
          {/if}
          </div>
        {/if}

        {#if adj.prev || adj.next}
          <nav class="lesson-nav" aria-label="Навигация по урокам">
            {#if adj.prev}
              <a class="lnav surface" href="#/lesson/{adj.prev.id}">
                <span class="lnav-dir"><ArrowLeft size={14} /> Предыдущий</span>
                <strong class="clamp-2">{adj.prev.order}. {adj.prev.title}</strong>
              </a>
            {:else}
              <span></span>
            {/if}
            {#if adj.next}
              <a class="lnav next surface" href="#/lesson/{adj.next.id}">
                <span class="lnav-dir">Следующий <ArrowRight size={14} /></span>
                <strong class="clamp-2">{adj.next.order}. {adj.next.title}</strong>
              </a>
            {/if}
          </nav>
        {/if}
      </div>
    {/if}
  {/if}
</div>

<style>
  .lesson {
    --reader-top-pad: calc(var(--safe-top) + var(--sp-2) + var(--winter-top-pad, 0px));
    --reader-hit: 44px;
    --reader-offset: calc(var(--reader-bar-height, var(--reader-top-pad) + var(--sp-2) + var(--reader-hit) + 2px) + var(--sp-3));
  }
  .reader-toolbar {
    position: sticky;
    top: 0;
    z-index: 20;
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: var(--sp-3);
    margin: 0 calc(-1 * var(--page-x));
    padding: var(--reader-top-pad) var(--page-x) var(--sp-2);
    background: color-mix(in srgb, var(--bg) 92%, transparent);
    backdrop-filter: blur(18px) saturate(1.3);
    -webkit-backdrop-filter: blur(18px) saturate(1.3);
    border-bottom: 1px solid var(--line);
  }
  .reading-progress { display: grid; gap: var(--sp-1); }
  .reading-caption {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: baseline;
    gap: 0 var(--sp-1);
    color: var(--ink-2);
    font-size: var(--text-xs);
  }
  .reading-caption strong { color: var(--ink); }
  .font-ctl { display: inline-flex; border-radius: var(--r-full); background: var(--surface); border: 1px solid var(--line); overflow: hidden; }
  .fbtn {
    min-width: var(--reader-hit);
    min-height: var(--reader-hit);
    padding: 0 var(--sp-2);
    border: 0;
    background: transparent;
    font-weight: 700;
    font-size: var(--text-sm);
    color: var(--ink-2);
    cursor: pointer;
    line-height: 1;
  }
  .fbtn:first-child { border-right: 1px solid var(--line); }
  .fbtn:focus-visible { outline-offset: -3px; }
  .fbtn:hover:not(:disabled) { background: var(--accent-soft); color: var(--accent); }
  .fbtn:disabled { opacity: 0.4; cursor: default; }
  .lesson-masthead {
    display: grid;
    gap: var(--sp-2);
    padding: var(--sp-5) 0 var(--sp-4);
    overflow-wrap: anywhere;
  }
  .lesson-masthead h1 {
    max-width: 32ch;
    font-size: clamp(var(--text-xl), 7.4vw, var(--text-3xl));
    text-wrap: balance;
  }
  .lesson-masthead.long h1 {
    font-size: clamp(var(--text-lg), 6.3vw, var(--text-2xl));
    text-wrap: pretty;
  }
  .body { display: flex; flex-direction: column; gap: var(--sp-4); padding-bottom: var(--sp-6); overflow-wrap: anywhere; }
  .read { display: flex; flex-direction: column; gap: var(--sp-4); }
  .read[hidden] { display: none; }
  .final, .sec { scroll-margin-top: var(--reader-offset); }
  .was { margin: 0 0 var(--sp-2); font-size: var(--text-sm); font-weight: 650; color: var(--danger); }
  .was.ok { color: var(--success); }
  .meta { gap: var(--sp-3); flex-wrap: wrap; font-size: var(--text-xs); }
  .meta .row { gap: 4px; }
  .goals-t { display: flex; align-items: center; gap: 6px; font-weight: 700; margin: var(--sp-3) 0 var(--sp-1); color: var(--c); }
  .goals { font-size: calc(var(--text-md) * var(--lesson-scale)); }
  .goals, .sum { margin: 0; padding-left: 1.2em; display: flex; flex-direction: column; gap: 4px; line-height: 1.48; }
  .small { font-size: var(--text-sm); line-height: 1.48; }
  .acts { gap: var(--sp-2); flex-wrap: wrap; margin-top: var(--sp-2); }
  .h { display: flex; align-items: center; gap: 10px; font-family: var(--font-display); font-size: var(--text-xl); margin: 0 0 var(--sp-3); }
  .n {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    flex: none;
    border-radius: 50%;
    padding: 0;
    line-height: 1;
    letter-spacing: 0;
    text-indent: 0;
    text-align: center;
    background: var(--c);
    color: #fff;
    font-family: var(--font-ui);
    font-size: 14px;
    font-weight: 700;
    font-variant-numeric: lining-nums proportional-nums;
    font-feature-settings: normal;
    contain: layout paint;
  }
  .text { font-family: var(--font-read); font-size: calc(var(--text-md, 1.05rem) * var(--lesson-scale, 1)); line-height: 1.68; color: var(--ink); }
  .text :global(p) { margin: 0 0 0.9em; }
  .lesson :global(.ref) { display: inline; padding: 0 2px; margin: 0; border: 0; background: none; font: inherit; color: var(--c); text-decoration: underline; text-decoration-style: dotted; text-underline-offset: 3px; cursor: pointer; }
  .check, .warm .ask { margin-top: var(--sp-3); padding: var(--sp-4); border-radius: var(--r-lg); border: 1px solid color-mix(in srgb, var(--c) 28%, var(--line)); background: color-mix(in srgb, var(--c) 4%, var(--surface)); }
  .check .eyebrow { color: var(--c); }
  .ask-q { font-weight: 650; margin: 4px 0 var(--sp-2); line-height: 1.42; }
  .exp { margin-top: var(--sp-2); font-size: var(--text-sm); color: var(--ink-2); }
  blockquote { margin: 0 0 var(--sp-2); padding: 12px 14px; border-radius: var(--r-md); border: 1px solid color-mix(in srgb, var(--c) 20%, var(--line)); background: var(--surface-2); font-family: var(--font-read); font-size: var(--text-sm); color: var(--ink-2); }
  .cq { margin: var(--sp-3) 0 0; padding: 13px 15px; border-radius: var(--r-md); border: 1px solid color-mix(in srgb, var(--c) 24%, var(--line)); background: color-mix(in srgb, var(--c) 6%, var(--surface)); }
  .cq .eyebrow { display: inline-flex; align-items: center; gap: 5px; color: var(--c); }
  .cq p { margin: 5px 0 0; font-family: var(--font-read); font-size: calc(var(--text-md) * var(--lesson-scale)); font-weight: 600; line-height: 1.44; }
  .lit { margin: 0; padding-left: 1.2em; display: flex; flex-direction: column; gap: 6px; font-size: var(--text-sm); line-height: 1.48; }
  .views { --gap: var(--sp-2); }
  .view { display: flex; flex-direction: column; gap: 4px; padding: var(--sp-3); border-radius: var(--r-md); font-size: var(--text-sm); line-height: 1.5; }
  .who { font-weight: 700; text-align: left; }
  .step-h { gap: 6px; align-items: center; }
  .skip { align-self: center; margin-top: 4px; padding: 4px; border: 0; background: none; color: var(--ink-3); font: inherit; font-size: var(--text-xs); cursor: pointer; }
  .steps { list-style: none; margin: var(--sp-2) 0 var(--sp-3); padding: 0; display: flex; flex-direction: column; gap: 8px; font-size: var(--text-sm); line-height: 1.4; }
  .steps li { display: flex; gap: 8px; align-items: flex-start; }
  .si {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    flex: none;
    border-radius: 50%;
    padding: 0;
    line-height: 1;
    letter-spacing: 0;
    text-indent: 0;
    text-align: center;
    font-family: var(--font-ui);
    font-variant-numeric: lining-nums proportional-nums;
    font-feature-settings: normal;
    contain: layout paint;
    background: var(--surface);
    color: var(--c);
  }
  .steps li.done .si { background: var(--success); color: #fff; }
  .lnk { padding: 0; border: 0; background: none; color: var(--c); font: inherit; font-weight: 650; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
  .reread { padding: var(--sp-3); border-radius: var(--r-md); background: var(--surface); }
  .toc { border-radius: var(--r-lg); overflow: hidden; }
  .toc summary {
    list-style: none;
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    padding: var(--sp-3) var(--sp-4);
    cursor: pointer;
    font-size: var(--text-sm);
    user-select: none;
  }
  .toc summary::-webkit-details-marker { display: none; }
  .toc :global(.toc-ico) { color: var(--c); flex: none; }
  .toc .dur { font-size: var(--text-xs); white-space: nowrap; flex: none; }
  .toc :global(.toc-chev) { color: var(--ink-3); flex: none; transition: transform var(--dur-2) var(--ease-out); }
  .toc[open] :global(.toc-chev) { transform: rotate(180deg); }
  .toc-body { padding: 0 var(--sp-3) var(--sp-3); display: flex; flex-direction: column; gap: var(--sp-2); }
  .toc-jumps { display: flex; flex-wrap: wrap; gap: 6px; padding-bottom: 4px; }
  .tjump {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 5px 10px;
    border-radius: var(--r-full);
    border: 1px solid color-mix(in srgb, var(--c) 30%, var(--line));
    background: color-mix(in srgb, var(--c) 7%, var(--surface));
    color: var(--c);
    font: inherit;
    font-size: var(--text-xs);
    font-weight: 600;
    cursor: pointer;
  }
  .toc-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
  .toc-item {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 7px 8px;
    border: 0;
    border-radius: var(--r-sm, 8px);
    background: none;
    color: var(--ink);
    font: inherit;
    font-size: var(--text-sm);
    text-align: left;
    cursor: pointer;
  }
  .toc-item:hover { background: var(--surface-2); }
  .toc-n {
    width: 22px;
    height: 22px;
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
    background: var(--surface-2);
    color: var(--ink-3);
  }
  .toc-item.opened .toc-n { background: var(--c); color: #fff; }
  .toc-tags { display: inline-flex; gap: 4px; flex: none; }
  .toc-tags span {
    font-size: 10px;
    font-weight: 650;
    color: var(--ink-3);
    padding: 2px 5px;
    border-radius: 5px;
    background: var(--surface-2);
  }
  .lesson-nav { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--sp-2); margin-top: var(--sp-2); }
  .lnav { display: flex; flex-direction: column; gap: 4px; padding: var(--sp-3); border-radius: var(--r-md); text-decoration: none; color: var(--ink); font-size: var(--text-xs); }
  .lnav.next { text-align: right; align-items: flex-end; }
  .lnav-dir { display: inline-flex; align-items: center; gap: 4px; color: var(--ink-3); font-weight: 600; }
  .lnav strong { font-size: var(--text-sm); line-height: 1.3; }
  .final { display: flex; flex-direction: column; gap: var(--sp-3); }
  .practicum { padding: var(--sp-3) var(--sp-4); border-radius: var(--r-lg); display: flex; flex-direction: column; gap: var(--sp-2); }
  .pr-head { display: flex; flex-direction: column; gap: 2px; }
  .pr-head p { margin: 0; }
  .pr-grid { display: flex; flex-direction: column; gap: 6px; margin-top: 2px; }
  .pr-link {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    width: 100%;
    text-align: left;
    font: inherit;
    padding: var(--sp-2) var(--sp-3);
    border-radius: var(--r-md);
    border: 1px solid var(--line);
    background: var(--bg);
    color: var(--ink);
    text-decoration: none;
    cursor: pointer;
    transition: border-color var(--dur-1) ease, background var(--dur-1) ease;
  }
  .pr-link:hover { border-color: color-mix(in srgb, var(--c) 50%, var(--line)); }
  .pr-link.exam {
    border-color: color-mix(in srgb, var(--c) 45%, var(--line));
    background: color-mix(in srgb, var(--c) 7%, var(--surface));
  }
  .pr-ico {
    width: 32px;
    height: 32px;
    flex: none;
    display: grid;
    place-items: center;
    border-radius: var(--r-sm);
    background: color-mix(in srgb, var(--c) 12%, var(--surface));
    color: var(--c);
  }
  .pr-txt { display: flex; flex-direction: column; gap: 1px; min-width: 0; flex: 1; }
  .pr-txt strong { font-size: var(--text-sm); line-height: 1.25; }
  .pr-txt small { font-size: var(--text-xs); line-height: 1.3; }
  .pr-link :global(.pr-arr) { color: var(--ink-3); flex: none; }
  .pr-games {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding-top: var(--sp-2);
    border-top: 1px solid var(--line);
  }
  .pr-games-lbl { font-size: 10.5px; }
  .pr-games-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
  .gpill {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 8px 10px;
    border-radius: var(--r-md);
    border: 1px solid var(--line);
    background: var(--bg);
    color: var(--ink);
    font: inherit;
    font-size: var(--text-xs);
    font-weight: 650;
    cursor: pointer;
    transition: border-color var(--dur-1) ease, background var(--dur-1) ease;
  }
  .gpill:hover { border-color: color-mix(in srgb, var(--c) 50%, var(--line)); background: color-mix(in srgb, var(--c) 6%, var(--surface)); }
  .gpill :global(svg) { color: var(--c); flex: none; }
  .shelf-chip {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    margin-left: 6px;
    padding: 2px 8px;
    border-radius: var(--r-full);
    border: 1px solid color-mix(in srgb, var(--c) 45%, var(--line));
    background: color-mix(in srgb, var(--c) 10%, var(--surface));
    color: var(--c);
    font: inherit;
    font-size: var(--text-2xs);
    font-weight: 650;
    cursor: pointer;
    vertical-align: middle;
  }
  .read-cards { display: flex; flex-direction: column; gap: 8px; margin-top: var(--sp-2); }
  .read-card {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 11px 13px;
    border-radius: var(--r-md);
    border: 1px solid var(--line);
  }
  .rc-body { display: flex; flex-direction: column; gap: 3px; }
  .rc-body strong { font-size: var(--text-sm); line-height: 1.3; }
  .rc-ch {
    align-self: flex-start;
    font-size: var(--text-2xs);
    font-weight: 650;
    color: var(--c);
    padding: 2px 7px;
    border-radius: var(--r-full);
    background: color-mix(in srgb, var(--c) 10%, var(--surface));
  }
  .rc-body small { font-size: var(--text-xs); line-height: 1.4; }
  .rc-open {
    align-self: flex-start;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 11px;
    border-radius: var(--r-full);
    border: 1px solid color-mix(in srgb, var(--c) 45%, var(--line));
    background: color-mix(in srgb, var(--c) 11%, var(--surface));
    color: var(--c);
    font: inherit;
    font-size: var(--text-xs);
    font-weight: 650;
    cursor: pointer;
  }
  .lib-acts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: var(--sp-2); }
  .lib-go {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 12px;
    border-radius: var(--r-full);
    border: 1px solid var(--line);
    background: var(--surface);
    color: var(--c);
    font: inherit;
    font-size: var(--text-xs);
    font-weight: 650;
    cursor: pointer;
  }
  .lib-go.ghost { color: var(--ink-2); }
</style>
