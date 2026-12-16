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
  import { onDestroy, onMount, tick } from 'svelte';
  import { fade, fly } from 'svelte/transition';
  import { Clock, Target, ArrowDown, ArrowLeft, ArrowRight, ListChecks, RotateCcw, CircleCheck, Lightbulb, Brain, CalendarClock, Check, CircleHelp as HelpCircle, BookOpen, ListTree, ChevronDown, ScrollText, Scale, Quote, Layers, Award, Compass, Swords, Crosshair, UserSearch, Crown, GitFork, X } from '@lucide/svelte';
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
  import { openSheet, ui } from '$lib/core/ui.svelte';
  import { logAnswer, skillOf } from '$lib/core/mastery';
  import { richText } from '$lib/core/utils/text';
  import { pluralN, WORDS } from '$lib/core/utils/format';
  import { noteAnswer } from '$lib/modules/quiz/mistakes';
  import { courseState, daysUntil, lessonAt, lessonRecalled, lessonSession, saveLessonSession, type LessonState } from './progress';
  import { lessonBlockSummary } from './filter';
  import { adjacentInTrack, lessonTrack, lessonsInTrack, TRACK_BY_ID } from './tracks';
  import { lessonPersonIds } from './lesson-quiz';
  import { buildLessonGamePools, GAME_MIN, lessonGameSummary, mapsForLesson } from './lesson-links';
  import { recommendationsForLesson } from './lesson-reading';
  import { HISTORICAL_MAPS } from '$lib/modules/maps/atlas';
  import RecallStep from './RecallStep.svelte';
  import { lessonDates } from './dates';
  import type { RecallAttempt } from './recall';
  import { lessonFigures, lessonHtml, lessonInline, paragraphs } from './text';
  import LessonFigures from './LessonFigures.svelte';
  import LessonContents, { type OutlineShortcut } from './LessonContents.svelte';
  import LessonReadingPanel from './LessonReadingPanel.svelte';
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
  type ReaderPanel = 'outline' | 'reading';
  let readerPanel = $state<ReaderPanel | null>(null);
  let readerDialog: HTMLDialogElement | undefined = $state();
  const hasNativeDialog = $derived(typeof readerDialog?.showModal === 'function');
  let readingFromOutline = $state(false);
  let inlineReadingOpen = $state(false);
  const outlineShortcuts: OutlineShortcut[] = [];
  if (firstMapSec >= 0 && blockSum?.maps) outlineShortcuts.push({ target: firstMapSec, icon: Compass, label: pluralN(blockSum.maps, WORDS.map) });
  if (firstDecisionSec >= 0 && blockSum?.decisions) outlineShortcuts.push({ target: firstDecisionSec, icon: GitFork, label: pluralN(blockSum.decisions, WORDS.decision) });
  if (firstDocSec >= 0 && blockSum?.documents) outlineShortcuts.push({ target: firstDocSec, icon: ScrollText, label: pluralN(blockSum.documents, WORDS.document) });
  if (firstDebateSec >= 0 && blockSum?.debates) outlineShortcuts.push({ target: firstDebateSec, icon: Scale, label: pluralN(blockSum.debates, WORDS.debate) });
  if (firstEssaySec >= 0) outlineShortcuts.push({ target: firstEssaySec, icon: Quote, label: 'Разбор эссе' });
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
  const hasReading = $derived(!!lesson?.literature?.length || readingList.length > 0);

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
  let readingSection = $state<number | undefined>();
  let positionTimer: ReturnType<typeof setTimeout> | undefined;
  let releaseAnchor: (() => void) | undefined;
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
      if (s.readingSection !== undefined && Number.isInteger(s.readingSection) &&
          s.readingSection >= 0 && s.readingSection < shown) {
        readingSection = s.readingSection;
      }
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
      readingSection = reqSec;
      phase = 'read';
    }
    if (shown) readingSection ??= shown - 1;
    loaded = true;
    // Back to a deliberate deep link, a saved history position, or the last section actually in view.
    await tick();
    if (Number.isInteger(reqSec) && reqSec >= 0 && reqSec < total) {
      scrollToSection(`sec-${reqSec}`);
      return;
    }
    if (backTo !== null) return void requestAnimationFrame(() => window.scrollTo(0, backTo));
    if (phase === 'final') scrollToSection('final');
    else if (phase === 'recall') scrollToSection('lesson-recall');
    else if (phase === 'read' && readingSection !== undefined) scrollToSection(`sec-${readingSection}`);
  });

  // Every change of the pass is saved, so a visit elsewhere does not wipe the answers.
  $effect(() => {
    if (!loaded || !lesson) return;
    // Spread reads every key, so a new answer re-runs this; IndexedDB needs plain objects, not state proxies.
    const snap = {
      shown, readingSection, phase, review: reviewing, scores: { ...scores },
      recalled: recalled ? $state.snapshot(recalled) : undefined, ts: Date.now(),
    };
    void saveLessonSession(lesson.id, snap);
  });
  function scheduleReaderPosition() {
    clearTimeout(positionTimer);
    if (!loaded || phase !== 'read' || !shown || readerPanel || ui.sheet || releaseAnchor) return;
    positionTimer = setTimeout(() => {
      if (phase !== 'read' || readerPanel || ui.sheet || releaseAnchor) return;
      // The visible reading band is just below the sticky controls. Intro/summary scroll doesn't erase the bookmark.
      const probe = toolbarHeight + Math.min(120, window.innerHeight * 0.18);
      for (let i = shown - 1; i >= 0; i--) {
        const rect = document.getElementById(`sec-${i}`)?.getBoundingClientRect();
        if (rect && rect.top <= probe && rect.bottom > probe) {
          readingSection = i;
          return;
        }
      }
    }, 140);
  }
  onDestroy(() => {
    clearTimeout(positionTimer);
    releaseAnchor?.();
  });

  function closeReaderPanel() {
    if (readerDialog?.open) readerDialog.close();
    readerPanel = null;
  }

  async function showReaderPanel(next: ReaderPanel, fromOutline = false) {
    if (typeof readerDialog?.showModal !== 'function') {
      // Keep these available on older WebViews without a native dialog.
      if (next === 'reading') {
        inlineReadingOpen = true;
        await tick();
        scrollToSection('lesson-reading-inline', true);
      } else {
        tocOpen = true;
        await tick();
        scrollToSection('lesson-outline-inline', true);
      }
      return;
    }
    const inDialog = readerDialog.open;
    if (inDialog && readerPanel === next) return;
    readerPanel = next;
    readingFromOutline = next === 'reading' && fromOutline;
    await tick();
    if (!readerDialog || readerPanel !== next) return;
    if (!readerDialog.open) readerDialog.showModal();

    const pane = readerDialog.querySelector<HTMLElement>('.outline-scroll');
    if (!pane) return;
    pane.scrollTop = 0;
    if (next === 'reading') {
      // Reusing the open modal keeps its original trigger for Escape/close and moves focus to the new title.
      readerDialog.querySelector<HTMLElement>('#reader-outline-title')?.focus({ preventScroll: true });
    } else if (inDialog) {
      readerDialog.querySelector<HTMLElement>('.reading-link.using-outline')?.focus({ preventScroll: true });
    } else {
      const current = pane.querySelector<HTMLElement>('[aria-current="location"]');
      if (current) {
        const distance = current.getBoundingClientRect().bottom - pane.getBoundingClientRect().bottom;
        if (distance > 0) pane.scrollTop += distance + 12;
      }
    }
  }
  $effect(() => {
    if (readerPanel) return router.addBackGuard(() => {
      if (!readerDialog?.open) return false;
      closeReaderPanel();
      return true;
    });
  });
  function chooseOutline(target: number) {
    closeReaderPanel();
    void jumpToSection(target);
  }
  function followReadingLink(href: string) {
    closeReaderPanel();
    goPracticum(href);
  }

  /** A forgotten point's section, shown under the checklist. */
  let reread = $state<number | null>(null);
  let rereadOrigin: HTMLButtonElement | null = null;
  const hasDates = $derived(!!lesson && lessonDates(lesson).length > 0);
  const due = $derived(!!st?.done && !!st.due && st.due <= Date.now());

  async function startRecall(review: boolean) {
    reviewing = review;
    reread = null;
    rereadOrigin = null;
    phase = 'recall';
    await tick();
    scrollToSection('lesson-recall', true);
  }
  async function openFinal() {
    phase = 'final';
    await tick();
    scrollToSection('final', true);
  }
  async function recallDone(a: RecallAttempt) {
    recalled = a;
    reread = null;
    rereadOrigin = null;
    if (lesson) await lessonRecalled(lesson.id, a.total ? a.got.length / a.total : 0);
    await openFinal();
  }
  const sectionDone = (i: number) => (lesson?.sections[i]?.check ?? []).every((_, k) => scores[`s${i}-${k}`] !== undefined);

  async function answer(key: string, q: Question, score: number) {
    const feedback = document.getElementById(`lesson-result-${key}`);
    const source = document.activeElement;
    const fromQuestion = feedback?.parentElement?.contains(source);
    scores[key] = score;
    if (!key.startsWith('w') && lesson) {
      void noteAnswer(q, score >= 0.999);
      logAnswer({ period: lesson.period, skill: skillOf(q), type: q.type, score, src: `lesson:${lesson.id}` });
    }
    await tick();
    // A check button can disappear; keep the keyboard at the answer, not on the page body.
    // If an input still has focus, let the live result speak without moving that focus.
    const focused = document.activeElement;
    const lostFocus = focused === document.body ||
      (focused === source && source instanceof HTMLButtonElement && source.disabled);
    if (fromQuestion && lostFocus && feedback?.isConnected) {
      feedback.focus({ preventScroll: true });
      feedback.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
  }

  function answerMessage(q: Question, score: number, previous: boolean) {
    const result = q.type === 'open' ? 'Ответ сверен с критериями.' :
      score >= 0.999 ? 'Верно.' : score > 0 ? 'Частично верно.' : 'Неверно.';
    let correction = '';
    if (score < 0.999 && q.type === 'single' && q.options[q.answer]) correction = ` Верный ответ: ${q.options[q.answer]}.`;
    if (score < 0.999 && q.type === 'multiple' && q.answers.length) {
      correction = ` Верные варианты: ${q.answers.map((i) => q.options[i]).filter(Boolean).join('; ')}.`;
    }
    return `${previous ? 'Вы уже отвечали на этот вопрос. ' : ''}${result}${correction}`;
  }

  async function openReread(section: number, trigger: HTMLButtonElement) {
    rereadOrigin = trigger;
    reread = section;
    await tick();
    scrollToSection('lesson-reread', true);
  }

  async function backToRecallPoint() {
    releaseAnchor?.();
    const origin = rereadOrigin;
    rereadOrigin = null;
    reread = null;
    await tick();
    if (origin?.isConnected) {
      origin.focus({ preventScroll: true });
      origin.scrollIntoView({ block: 'center', behavior: 'instant' });
    } else scrollToSection('lesson-recall', true);
  }

  /** Lazy figures above a jump may acquire their real heights just after the reader scrolls. */
  function stabilizeReadingAnchor(target: HTMLElement) {
    const flow = target.closest('.lesson');
    if (!flow || typeof ResizeObserver === 'undefined') return;
    const inputEvents = ['pointerdown', 'touchstart', 'wheel', 'keydown'] as const;
    const observer = new ResizeObserver(align);
    const timer = setTimeout(stop, 2000);
    let nextFrame = 0;
    function align() {
      if (releaseAnchor !== stop) return;
      if (!target.isConnected) return stop();
      const offset = parseFloat(getComputedStyle(target).scrollMarginTop);
      if (Number.isFinite(offset) && Math.abs(target.getBoundingClientRect().top - offset) > 2) {
        target.scrollIntoView({ block: 'start', behavior: 'auto' });
      }
    }
    function stop() {
      observer.disconnect();
      clearTimeout(timer);
      cancelAnimationFrame(nextFrame);
      for (const event of inputEvents) window.removeEventListener(event, stop, true);
      if (releaseAnchor === stop) releaseAnchor = undefined;
    }
    // Preserve the jump across brief layout changes, but never override the next user gesture.
    releaseAnchor = stop;
    for (const event of inputEvents) window.addEventListener(event, stop, { capture: true, passive: true });
    observer.observe(flow);
    // Let the app shell's first navigation frame finish before rechecking the reader's own anchor.
    nextFrame = requestAnimationFrame(() => { nextFrame = requestAnimationFrame(align); });
  }

  // Keep the new heading visible and focusable beneath the reading controls.
  function scrollToSection(id: string, interactive = false) {
    const target = document.getElementById(id);
    if (!target) return;
    releaseAnchor?.();
    if (interactive) {
      const heading = target.querySelector<HTMLElement>('h2[tabindex="-1"]');
      const summary = target.tagName === 'DETAILS' ? target.querySelector<HTMLElement>(':scope > summary') : null;
      (heading ?? summary ?? target).focus({ preventScroll: true });
    }
    // Distant jumps should not pan through unread sections and their lazy illustrations.
    const nearby = Math.abs(target.getBoundingClientRect().top) <= window.innerHeight;
    const smooth = interactive && nearby && motionOK();
    target.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
    if (!smooth) stabilizeReadingAnchor(target);
  }

  async function next() {
    if (!lesson) return;
    readingSection = shown;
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
    readingSection = i;
    if (shown <= i) {
      shown = i + 1;
      void lessonAt(lesson.id, shown);
    }
    tocOpen = false;
    await tick();
    scrollToSection(`sec-${i}`, true);
  }

  const check = () => lesson && navigate(`/quiz/run?src=lesson&id=${lesson.id}`);
</script>

<svelte:window onscroll={scheduleReaderPosition} />

{#snippet literatureButton(source: 'intro' | 'dialog' | 'inline' | 'summary')}
  <button type="button" class="reading-link" class:reading-intro={source === 'intro'} class:using-outline={source === 'dialog'}
    aria-haspopup={hasNativeDialog && source !== 'dialog' ? 'dialog' : undefined}
    aria-controls={source === 'dialog' ? undefined : hasNativeDialog ? 'reader-outline' : 'lesson-reading-inline'}
    aria-expanded={hasNativeDialog ? undefined : inlineReadingOpen}
    onclick={() => showReaderPanel('reading', source === 'dialog')}>
    <BookOpen size={16} aria-hidden="true" />
    <span>Литература к уроку</span>
    <ArrowRight size={15} aria-hidden="true" />
  </button>
{/snippet}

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
  <div class="ask" role="group" aria-labelledby={`lesson-prompt-${key}`}>
    <p class="ask-q" id={`lesson-prompt-${key}`}>{q.prompt}</p>
    {#if img}<QuestionImage src={img} />{/if}
    {#if q.excerpt}<blockquote>{q.excerpt}</blockquote>{/if}
    <QC {q} revealed={done} onsubmit={(s: number) => answer(key, q, s)} />
    <p class="ask-result" id={`lesson-result-${key}`} role="status" aria-atomic="true" tabindex="-1"
      class:has-result={done} class:ok={done && scores[key]! >= 0.999}
      class:wrong={done && scores[key] === 0 && q.type !== 'open'}>
      {#if done}{answerMessage(q, scores[key]!, restored.has(key))}{/if}
    </p>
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
        <button type="button" class="outline-trigger" aria-label="Содержание урока"
          aria-haspopup={hasNativeDialog ? 'dialog' : undefined}
          aria-controls={hasNativeDialog ? 'reader-outline' : 'lesson-outline-inline'}
          aria-expanded={hasNativeDialog ? readerPanel === 'outline' : tocOpen}
          disabled={!loaded} onclick={() => showReaderPanel('outline')}>
          <span><ListTree size={15} aria-hidden="true" /> <span class="outline-word">Разделы</span></span>
          <strong class="num" aria-hidden="true">{shown} / {total}</strong>
        </button>
        <ProgressBar value={total ? shown / total : 0} height={4} label={`Открыто разделов: ${shown} из ${total}`} />
      </div>
      <div class="font-ctl" role="group" aria-label="Размер текста урока">
        <button type="button" class="fbtn" aria-label="Уменьшить шрифт" disabled={scaleIdx === 0} onclick={() => bumpScale(-1)}>А−</button>
        <button type="button" class="fbtn" aria-label="Увеличить шрифт" disabled={scaleIdx === SCALES.length - 1} onclick={() => bumpScale(1)}>А+</button>
      </div>
    </div>

    <dialog class="outline-dialog" id="reader-outline" bind:this={readerDialog} aria-labelledby="reader-outline-title"
      onclose={() => { if (!readerDialog?.open) readerPanel = null; }}>
      <div class="outline-head">
        <div>
          {#if readerPanel !== 'reading'}<p class="eyebrow">{shown} из {total} открыто</p>{/if}
          <h2 id="reader-outline-title" tabindex="-1">{readerPanel === 'reading' ? 'Литература к уроку' : 'Содержание урока'}</h2>
        </div>
        <IconButton icon={X} label={readerPanel === 'reading' ? 'Закрыть литературу' : 'Закрыть содержание'}
          variant="surface" size={44} onclick={closeReaderPanel} />
      </div>
      {#if readerPanel === 'outline' && hasReading}
        <div class="outline-actions">{@render literatureButton('dialog')}</div>
      {/if}
      {#if readerPanel}
        <div class="outline-scroll">
          {#if readerPanel === 'reading'}
            {#if readingFromOutline}
              <button type="button" class="reading-link" onclick={() => showReaderPanel('outline')}>
                <ArrowLeft size={16} aria-hidden="true" /> К разделам
              </button>
            {/if}
            <LessonReadingPanel literature={lesson.literature} reading={readingList} {shelfBooks} onopen={followReadingLink} />
          {:else}
            <LessonContents sections={lesson.sections} {shown} current={phase === 'read' ? readingSection : undefined}
              shortcuts={outlineShortcuts} onchoose={chooseOutline} />
          {/if}
        </div>
      {/if}
    </dialog>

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
          {#if shown === 0 && !st?.done && phase === 'read'}
            <div class="entry-actions">
              <Button iconRight={ArrowDown} onclick={next}>К первому разделу</Button>
              {#if lesson.warmup?.length}
                <Button variant="secondary" icon={Lightbulb} onclick={() => scrollToSection('lesson-warmup', true)}>Разминка</Button>
              {/if}
            </div>
          {:else if st?.done && phase !== 'recall'}
            <p class="muted small review-caption">{st.due ? (due ? 'Пора повторить: сначала вспомните урок по памяти, потом проверка.' : `Повторение через ${pluralN(daysUntil(st.due), WORDS.day)}.`) : 'Все повторения пройдены.'}</p>
            <div class="row acts">
              <Button icon={due ? Brain : RotateCcw} onclick={() => (due ? startRecall(true) : check())}>{due ? 'Начать повторение' : 'Пройти проверку'}</Button>
              {#if !due}<Button variant="secondary" icon={Brain} onclick={() => startRecall(true)}>Вспомнить по памяти</Button>{/if}
              {#if shown < total}<Button variant="secondary" onclick={() => { shown = total; phase = 'final'; }}>Открыть текст</Button>{/if}
            </div>
          {/if}
          {#if hasReading}{@render literatureButton('intro')}{/if}
          {#if lesson.question}
            <div class="cq"><span class="eyebrow"><HelpCircle size={14} /> Главный вопрос урока</span><p>{@html lessonInline(lesson.question)}</p></div>
          {/if}
          <details class="lesson-goals">
            <summary><Target size={16} aria-hidden="true" /> <span class="grow">После урока вы сможете</span><ChevronDown size={16} class="goal-chev" aria-hidden="true" /></summary>
            <ul class="goals">{#each lesson.goals as g (g)}<li>{g}</li>{/each}</ul>
          </details>
        </Card>

        {#if hasReading && readerDialog && !hasNativeDialog}
          <details class="toc surface" id="lesson-reading-inline" bind:open={inlineReadingOpen}>
            <summary>
              <BookOpen size={16} class="toc-ico" aria-hidden="true" />
              <strong class="grow">Литература к уроку</strong>
              <ChevronDown size={16} class="toc-chev" aria-hidden="true" />
            </summary>
            {#if inlineReadingOpen}
              <div class="toc-body">
                <LessonReadingPanel literature={lesson.literature} reading={readingList} {shelfBooks} onopen={followReadingLink} />
              </div>
            {/if}
          </details>
        {/if}

        {#if lesson.sections.length > 1 || (readerDialog && !hasNativeDialog)}
          <details class="toc surface" id="lesson-outline-inline" bind:open={tocOpen}>
            <summary>
              <ListTree size={16} class="toc-ico" aria-hidden="true" />
              <strong class="grow">Содержание урока</strong>
              <span class="muted num dur">{pluralN(lesson.sections.length, WORDS.section)}</span>
              <ChevronDown size={16} class="toc-chev" aria-hidden="true" />
            </summary>
            <div class="toc-body">
              {#if hasReading}{@render literatureButton('inline')}{/if}
              <LessonContents sections={lesson.sections} {shown} current={phase === 'read' ? readingSection : undefined}
                shortcuts={outlineShortcuts} onchoose={chooseOutline} />
            </div>
          </details>
        {/if}

        {#if phase === 'recall'}
          <section class="sec" id="lesson-recall" tabindex="-1" aria-label="Пересказ по памяти">
            <RecallStep {lesson} review={reviewing} ondone={recallDone}
              onchecked={() => scrollToSection('lesson-recall', true)} onreread={openReread} />
          </section>
          {#if reread}
            {@const sec = lesson.sections[reread - 1]}
            {#if sec}
              <section class="sec reread" id="lesson-reread" aria-labelledby="lesson-reread-title"
                in:fade={{ duration: motionOK() ? 200 : 0 }}>
                <h2 id="lesson-reread-title" class="h" tabindex="-1"><span class="num n">{reread}</span>{sec.title}</h2>
                <Button variant="secondary" icon={ArrowLeft} onclick={backToRecallPoint}>К пункту пересказа</Button>
                {@render body(sec, reread - 1)}
              </section>
            {/if}
          {/if}
        {/if}
        <!-- Hidden, not removed, while recalling: the answered questions keep the student's own choices. -->
        <div class="read" hidden={phase === 'recall'}>
        {#if shown === 0 && !st?.done}
          {#if lesson.warmup?.length}
            <section class="sec warm" id="lesson-warmup">
              <h2 class="h" tabindex="-1"><Lightbulb size={18} /> Сначала попробуйте ответить</h2>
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
              <div class="next-section">
                <div>
                  <span class="eyebrow">Следующий раздел · {i + 2} из {total}</span>
                  <strong>{lesson.sections[i + 1]?.title}</strong>
                </div>
                {#if !sectionDone(i)}
                  <p class="muted small">Ответьте на {(sec.check?.length ?? 0) > 1 ? 'вопросы' : 'вопрос'} выше, чтобы открыть раздел.</p>
                {/if}
                <Button full disabled={!sectionDone(i)} iconRight={ArrowDown} onclick={next}>Продолжить чтение</Button>
              </div>
            {/if}
          </section>
        {/each}

        {#if readAll && phase === 'read' && !st?.done}
          <Card tone="gold" padding="md">
            <strong class="row step-h"><Brain size={18} /> Теперь — вспомнить</strong>
            <p class="muted small">Все разделы открыты. Когда будете готовы, закройте текст и запишите всё, что запомнили. Затем сверьтесь с пунктами урока.</p>
            <Button full icon={Brain} onclick={() => startRecall(false)}>Вспомнить урок по памяти</Button>
            <button type="button" class="skip" onclick={openFinal}>Пропустить пересказ</button>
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
            {#if hasReading}{@render literatureButton('summary')}{/if}
          </section>
        {/if}
        </div>

        {#if phase === 'final'}
          <div id="final" class="final">
          <Card tone="gold" padding="md">
            <h2 class="final-heading" tabindex="-1">Закрепление</h2>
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
  .reading-progress { display: grid; align-items: center; position: relative; container-type: inline-size; }
  .reading-progress :global(.bar) { position: absolute; inset: auto 0 0; pointer-events: none; }
  .outline-trigger {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    min-height: var(--reader-hit);
    gap: 0 var(--sp-1);
    padding: var(--sp-1) 0 var(--sp-2);
    border: 0;
    background: transparent;
    color: var(--ink-2);
    font-size: var(--text-xs);
    line-height: 1.2;
    cursor: pointer;
  }
  .outline-trigger > span { display: inline-flex; align-items: center; min-width: 0; gap: var(--sp-1); }
  .outline-trigger .outline-word { overflow-wrap: anywhere; }
  @container (max-width: 5.75rem) {
    .outline-trigger .outline-word { display: none; }
    .outline-trigger { justify-content: center; gap: 0 var(--sp-2); }
  }
  .outline-trigger strong { color: var(--ink); }
  .outline-trigger :global(svg) { flex: none; color: var(--accent); }
  .outline-dialog {
    position: fixed;
    inset: auto 0 0;
    width: min(100%, 38rem);
    max-width: 100%;
    max-height: calc(100dvh - var(--safe-top) - var(--sp-3));
    margin: 0 auto;
    color: var(--ink);
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--r-xl) var(--r-xl) 0 0;
    padding: 0;
    overflow: hidden;
  }
  .outline-dialog:not([open]) { display: none; }
  .outline-dialog[open] { display: flex; flex-direction: column; }
  .outline-dialog::backdrop { background: var(--scrim); }
  .outline-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: var(--sp-2);
    flex: none;
    padding: var(--sp-4) var(--sp-4) var(--sp-3);
    border-bottom: 1px solid var(--line);
  }
  .outline-head > div { min-width: 0; }
  .outline-head h2 { font-size: var(--text-xl); overflow-wrap: anywhere; }
  .outline-actions {
    flex: none;
    padding: var(--sp-3) var(--sp-4) 0;
  }
  .outline-scroll {
    min-height: 0;
    overflow: auto;
    overscroll-behavior: contain;
    padding: var(--sp-3) var(--sp-4) calc(var(--sp-4) + var(--safe-bottom));
  }
  @media (max-height: 430px) {
    .outline-head { padding-block: var(--sp-2); }
    .outline-actions, .outline-scroll { padding-top: var(--sp-2); }
  }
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
  .final, .sec, .toc { scroll-margin-top: var(--reader-offset); }
  .ask-result {
    color: var(--ink);
    font-size: var(--text-sm);
    font-weight: 650;
    line-height: 1.4;
    scroll-margin: var(--reader-offset) 0 calc(var(--tabbar-h) + var(--safe-bottom) + var(--sp-2));
  }
  .ask-result.has-result { margin-top: var(--sp-2); }
  .ask-result.ok { color: var(--success); }
  .ask-result.wrong { color: var(--danger); }
  .meta { gap: var(--sp-3); flex-wrap: wrap; font-size: var(--text-xs); }
  .meta .row { gap: 4px; }
  .entry-actions, .acts { display: flex; align-items: center; flex-wrap: wrap; gap: var(--sp-2); margin-top: var(--sp-2); }
  .entry-actions { margin-top: var(--sp-3); align-items: stretch; }
  .entry-actions :global(.btn), .acts :global(.btn) {
    max-width: 100%;
    min-height: 44px;
    height: auto;
    padding-block: var(--sp-2);
    white-space: normal;
  }
  .entry-actions :global(.btn.primary) { flex: 1 1 10rem; }
  .review-caption { margin-top: var(--sp-2); }
  .reading-link {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-2);
    min-height: 44px;
    max-width: 100%;
    padding: var(--sp-1) var(--sp-2);
    border: 0;
    border-radius: var(--r-sm);
    background: transparent;
    color: var(--accent);
    font-size: var(--text-sm);
    font-weight: 650;
    line-height: 1.25;
    text-align: left;
    cursor: pointer;
  }
  .reading-link > span { min-width: 0; overflow-wrap: anywhere; }
  .reading-link:hover { background: var(--accent-soft); }
  .reading-link :global(svg) { flex: none; }
  .reading-link.reading-intro { margin-top: var(--sp-2); }
  .outline-scroll .reading-link, .toc-body .reading-link { margin-bottom: var(--sp-2); }
  .outline-actions .using-outline { background: var(--accent-soft); }
  .lesson-goals { margin-top: var(--sp-2); }
  .lesson-goals summary {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    min-height: 44px;
    padding: var(--sp-1) 0;
    color: var(--ink);
    font-weight: 650;
    cursor: pointer;
    list-style: none;
  }
  .lesson-goals summary::-webkit-details-marker { display: none; }
  .lesson-goals summary :global(svg) { flex: none; color: var(--accent); }
  .lesson-goals[open] :global(.goal-chev) { transform: rotate(180deg); }
  .goals { font-size: calc(var(--text-md) * var(--lesson-scale)); }
  .goals, .sum { margin: 0; padding-left: 1.2em; display: flex; flex-direction: column; gap: 4px; line-height: 1.48; }
  .small { font-size: var(--text-sm); line-height: 1.48; }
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
  .cq .eyebrow :global(svg) { flex: none; }
  .cq p { margin: 5px 0 0; font-family: var(--font-read); font-size: calc(var(--text-md) * var(--lesson-scale)); font-weight: 600; line-height: 1.44; }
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
  .reread :global(.btn) {
    min-height: 44px;
    height: auto;
    max-width: 100%;
    margin-bottom: var(--sp-3);
    white-space: normal;
    padding-block: var(--sp-2);
  }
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
    min-height: 44px;
  }
  .toc summary::-webkit-details-marker { display: none; }
  .toc :global(.toc-ico) { color: var(--c); flex: none; }
  .toc .dur { font-size: var(--text-xs); white-space: nowrap; flex: none; }
  .toc :global(.toc-chev) { color: var(--ink-3); flex: none; transition: transform var(--dur-2) var(--ease-out); }
  .toc[open] :global(.toc-chev) { transform: rotate(180deg); }
  .toc-body { padding: 0 var(--sp-3) var(--sp-3); }
  .next-section {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--sp-2);
    margin-top: var(--sp-3);
    padding: var(--sp-3);
    border: 1px solid var(--line);
    border-radius: var(--r-lg);
    background: var(--surface);
  }
  .next-section strong { display: block; font-size: var(--text-lg); line-height: 1.25; }
  .next-section :global(.btn) {
    white-space: normal;
    min-height: 44px;
    height: auto;
    padding-block: var(--sp-2);
  }
  .lesson-nav { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--sp-2); margin-top: var(--sp-2); }
  .lnav { display: flex; flex-direction: column; gap: 4px; padding: var(--sp-3); border-radius: var(--r-md); text-decoration: none; color: var(--ink); font-size: var(--text-xs); }
  .lnav.next { text-align: right; align-items: flex-end; }
  .lnav-dir { display: inline-flex; align-items: center; gap: 4px; color: var(--ink-3); font-weight: 600; }
  .lnav strong { font-size: var(--text-sm); line-height: 1.3; }
  .final { display: flex; flex-direction: column; gap: var(--sp-3); }
  .final-heading { font-size: var(--text-lg); }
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
</style>
