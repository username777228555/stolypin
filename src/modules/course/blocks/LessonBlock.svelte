<script lang="ts">
  /**
   * Interactive lesson blocks:
   *  - `argument` & `essay-builder`: interactive WSOSh essay task builder (order Fact → Analysis → View → Conclusion
   *    while rejecting olympiad traps) + full canonical sample view
   *  - `document`: clean primary-source reading view + on-demand button «Определить вид источника» + link to 50-point trainer
   *  - `debate`: clean editorial historiographical comparison cards
   *  - `chain`: causal chain + interactive «Собрать порядок» drill
   *  - `pitfalls`: «Не путать» reference + interactive A-vs-B self-check
   *  - `essay`: real olympiad quote breakdown with interactive neutral-task picker vs traps
   *  - `system`: «Было → Стало» institutional evolution diagram with directly visible limitations
   *  - `source-compare`: contrasting primary-source analysis («Сопоставление источников»)
   *  - `table`, `numbers`: structured reference visuals
   */
  import { slide, fly } from 'svelte/transition';
  import {
    ScrollText,
    Scale,
    ArrowDown,
    TriangleAlert,
    ChartColumn,
    Quote,
    Table2,
    Eye,
    EqualNot,
    Check,
    X,
    RotateCcw,
    Layers,
    ArrowRight,
    GitCompareArrows,
    Puzzle,
    Tag,
    Map as MapIcon,
    Compass,
    GitFork,
    EyeOff,
    Target,
  } from '@lucide/svelte';
  import type { LessonBlock } from '$lib/core/content/schema';
  import { kb } from '$lib/core/content/kb.svelte';
  import { navigate } from '$lib/core/router.svelte';
  import { leaveFrom } from '$lib/core/return-point.svelte';
  import { logAnswer } from '$lib/core/mastery';
  import { haptic } from '$lib/core/platform';
  import { pluralN, WORDS } from '$lib/core/utils/format';
  import { lessonInline as h } from '../text';
  import { GENRES, type SourceGenre } from './genres';
  import {
    blindExcerpt,
    buildGenreOptions,
    buildMarkerSegments,
    explainGenreTrap,
    extractYearSpan,
  } from '../projects';
  import MapCanvas from '$lib/modules/maps/MapCanvas.svelte';
  import {
    buildLocateQueue,
    findCourseMapById,
    findMapById,
    type BlindMapPoint,
  } from '$lib/modules/maps/atlas';
  import {
    buildChainQuiz,
    buildEssayPuzzle,
    buildEssayTaskChoices,
    buildPitfallQuiz,
    ESSAY_ROLE_LABEL,
    evaluateEssaySelection,
  } from './interactive';

  let {
    b,
    docProjectId,
    lessonTitle,
  }: {
    b: LessonBlock;
    /** Optional project ID (`lessonId:sX:docY`) for deep-linking a `document` block into «Исторический проект». */
    docProjectId?: string;
    /** Lesson title for «← К уроку» return banner when navigating to projects or maps. */
    lessonTitle?: string;
  } = $props();

  function goWithReturn(href: string) {
    if (lessonTitle) leaveFrom(lessonTitle);
    navigate(href);
  }

  // ——— Document state (clean reading view + blind WSOSh drill toggle) ———
  let shown = $state<Record<number, boolean>>({});
  let docBlind = $state(false);
  let docBlindRevealed = $state(false);
  let docGenreOpen = $state(false);
  let docGenrePick = $state<SourceGenre | null>(null);
  let docGenreShown = $state(false);
  const docGenreOpts = $derived(b.type === 'document' ? buildGenreOptions(b.genre) : []);
  const docTrapMsg = $derived(
    b.type === 'document' && docGenrePick ? explainGenreTrap(docGenrePick, b.genre) : undefined,
  );
  const docYearSpan = $derived(b.type === 'document' ? extractYearSpan(b.date) : undefined);
  const docExcerptShown = $derived(
    b.type === 'document'
      ? docBlind && !docBlindRevealed
        ? blindExcerpt(b.excerpt, docYearSpan)
        : b.excerpt
      : '',
  );
  const docMarkerSegments = $derived(
    b.type === 'document' && docBlind && docBlindRevealed && b.clues?.length
      ? buildMarkerSegments(b.excerpt, b.clues)
      : null,
  );

  // ——— Argument / Essay-builder state ———
  let argMode = $state<'build' | 'sample'>('build');
  let argVariant = $state(0);
  let argSelected = $state<string[]>([]);
  let argChecked = $state(false);
  const essayPuzzle = $derived(
    b.type === 'argument' || b.type === 'essay-builder' ? buildEssayPuzzle(b, argVariant) : null,
  );
  const essayEval = $derived(
    essayPuzzle && argChecked ? evaluateEssaySelection(essayPuzzle, argSelected) : null,
  );

  function toggleEssayCard(id: string) {
    if (argChecked) {
      argChecked = false;
    }
    if (argSelected.includes(id)) {
      argSelected = argSelected.filter((x) => x !== id);
    } else {
      argSelected = [...argSelected, id];
    }
  }
  function resetEssayPuzzle() {
    argSelected = [];
    argChecked = false;
  }

  // ——— Chain interactive ordering state ———
  let chainMode = $state<'read' | 'order'>('read');
  let chainPicked = $state<number[]>([]);
  const chainQuiz = $derived(b.type === 'chain' ? buildChainQuiz(b) : []);
  const chainComplete = $derived(b.type === 'chain' && chainPicked.length === b.steps.length);
  const chainAllRight = $derived(chainComplete && chainPicked.every((origIdx, pos) => origIdx === pos));
  function pickChainStep(origIdx: number) {
    if (chainPicked.includes(origIdx)) {
      chainPicked = chainPicked.filter((x) => x !== origIdx);
    } else {
      chainPicked = [...chainPicked, origIdx];
    }
  }

  // ——— Pitfalls interactive A-vs-B check state ———
  let pitMode = $state<'read' | 'quiz'>('read');
  let pitPicks = $state<Record<number, 'a' | 'b'>>({});
  const pitQuiz = $derived(b.type === 'pitfalls' ? buildPitfallQuiz(b) : []);

  // ——— Essay quote interactive task formulation state ———
  let essayPicked = $state<Record<number, number>>({});
  let essayShowAll = $state(false);
  const essayPartChoices = $derived(
    b.type === 'essay' ? b.parts.map((p) => buildEssayTaskChoices(p)) : [],
  );

  // ——— System («Было → Стало») state ———
  let sysStage = $state(0);

  // ——— Source-compare («Сопоставление источников») state ———
  let cmpRevealed = $state(false);

  // ——— Embedded historical map (`map`) state ———
  const inlineMap = $derived(b.type === 'map' ? findMapById(b.mapId) : undefined);
  const isCourseMap = $derived(inlineMap ? Boolean(findCourseMapById(inlineMap.id)) : false);
  let mapMode = $state<'explore' | 'quiz'>('explore');
  let mapPointId = $state<string | null>(null);
  let mapQuizQueue = $state<BlindMapPoint[]>([]);
  let mapQuizIdx = $state(0);
  let mapQuizPicked = $state<string | null>(null);
  let mapQuizHits = $state(0);
  let mapQuizDone = $state(false);
  const mapSelectedPoint = $derived(
    inlineMap
      ? (inlineMap.points.find((p) => p.id === mapPointId) ?? inlineMap.points[0])
      : undefined,
  );
  const mapQuizTarget = $derived(mapQuizQueue[mapQuizIdx]);

  function startInlineMapQuiz() {
    if (!inlineMap) return;
    mapMode = 'quiz';
    mapQuizQueue = buildLocateQueue(inlineMap).slice(0, Math.min(3, inlineMap.points.length));
    mapQuizIdx = 0;
    mapQuizPicked = null;
    mapQuizHits = 0;
    mapQuizDone = false;
  }

  function pickInlineMapPoint(pt: BlindMapPoint) {
    if (mapMode === 'explore') {
      mapPointId = pt.id;
      return;
    }
    if (!mapQuizTarget || mapQuizPicked || !inlineMap) return;
    mapQuizPicked = pt.id;
    const ok = pt.id === mapQuizTarget.id;
    if (ok) {
      mapQuizHits++;
      haptic('success');
    } else {
      haptic('error');
    }
    logAnswer({
      period: inlineMap.period,
      skill: 'dates',
      entity: mapQuizTarget.entityId,
      type: 'single',
      score: ok ? 1 : 0,
      src: 'lesson-map',
    });
  }

  function nextInlineMapStep() {
    if (mapQuizIdx + 1 < mapQuizQueue.length) {
      mapQuizIdx++;
      mapQuizPicked = null;
    } else {
      mapQuizDone = true;
    }
  }

  // ——— Historical dilemma (`decision`) state ———
  let decPicked = $state<number | null>(null);
</script>

{#if b.type === 'table'}
  <figure class="blk table">
    {#if b.title}<figcaption class="cap"><Table2 size={15} /> {@html h(b.title)}</figcaption>{/if}
    <div class="scroll">
      <table style:--cols={b.head.length}>
        <thead><tr>{#each b.head as c, i (i)}<th>{@html h(c)}</th>{/each}</tr></thead>
        <tbody>
          {#each b.rows as r, i (i)}<tr>{#each r as c, j (j)}<td>{@html h(c)}</td>{/each}</tr>{/each}
        </tbody>
      </table>
    </div>
    {#if b.note}<p class="note">{@html h(b.note)}</p>{/if}
  </figure>

{:else if b.type === 'document'}
  {@const g = GENRES[b.genre]}
  {@const blindHidden = docBlind && !docBlindRevealed}
  <article class="blk doc" class:blind-on={blindHidden}>
    <div class="blk-top">
      <span class="eyebrow"><ScrollText size={14} /> Источник</span>
      <div class="mode-switch" role="group" aria-label="Режим работы с источником">
        <button
          type="button"
          class="mbtn"
          class:on={!docBlind}
          onclick={() => {
            docBlind = false;
            docBlindRevealed = false;
          }}
        >
          Разбор
        </button>
        <button
          type="button"
          class="mbtn"
          class:on={docBlind}
          onclick={() => {
            docBlind = true;
            docBlindRevealed = false;
            docGenrePick = null;
            docGenreOpen = true;
          }}
        >
          Слепой ВсОШ
        </button>
      </div>
    </div>

    {#if blindHidden}
      <header class="doc-head blind-head">
        <span class="blind-pill"><EyeOff size={13} /> Шапка и даты скрыты — сначала атрибутируйте текст сами</span>
      </header>
    {:else}
      <header class="doc-head" in:fly={{ y: 4, duration: 160 }}>
        <h3 class="doc-t">
          {#if b.source && kb.get(b.source)}
            <a class="ref" href="#/entity/{b.source}" data-ref={b.source}>{b.title}</a>
          {:else}
            {b.title}
          {/if}
        </h3>
        {#if b.author || b.date}<p class="meta">{[b.author, b.date].filter(Boolean).join(' · ')}</p>{/if}
      </header>
    {/if}

    <blockquote class="paper">
      {#if docMarkerSegments}
        {#each docMarkerSegments as seg, si (si)}
          {#if seg.marker}<mark class="clue-hl">{seg.text}</mark>{:else}{seg.text}{/if}
        {/each}
      {:else}
        {docExcerptShown}
      {/if}
    </blockquote>

    {#if !blindHidden && (docGenreShown || (docGenrePick && !docGenreOpen))}
      <p class="genre" in:fly={{ y: 4, duration: 160 }}><strong>{g.label}</strong> — {g.purpose}</p>
    {:else}
      {#if !blindHidden}
        <div class="genre-bar">
          <button
            type="button"
            class="act-btn"
            class:on={docGenreOpen}
            onclick={() => (docGenreOpen = !docGenreOpen)}
          >
            <Tag size={13} /> {docGenreOpen ? 'Скрыть выбор вида' : 'Определить вид источника'}
          </button>
          {#if !docGenreOpen && !docGenrePick}
            <button type="button" class="quiet-link" onclick={() => (docGenreShown = true)}>
              Показать вид
            </button>
          {/if}
        </div>
      {/if}
      {#if blindHidden || docGenreOpen}
        <div class="genre-panel" transition:slide={{ duration: 190 }}>
          <p class="hint-line">К какому виду относится этот источник по цели создания?</p>
          <div class="genre-grid">
            {#each docGenreOpts as opt (opt)}
              {@const picked = docGenrePick === opt}
              {@const right = opt === b.genre}
              <button
                type="button"
                class="gopt"
                class:ok={docGenrePick !== null && right}
                class:bad={picked && !right}
                onclick={() => (docGenrePick = opt)}
              >
                <strong>{GENRES[opt].label}</strong>
                <small>{GENRES[opt].purpose}</small>
              </button>
            {/each}
          </div>
          {#if docGenrePick}
            <div class="fb" class:ok={docGenrePick === b.genre} class:bad={docGenrePick !== b.genre} in:fly={{ y: 4, duration: 160 }}>
              {#if docGenrePick === b.genre}
                <p><strong>Верно:</strong> {g.label.toLowerCase()} — {g.purpose}.</p>
              {:else}
                <p><strong>На самом деле:</strong> это <strong>{g.label.toLowerCase()}</strong>.{#if docTrapMsg} {docTrapMsg}{/if}</p>
              {/if}
            </div>
          {/if}
        </div>
      {/if}
    {/if}

    {#if blindHidden}
      <button type="button" class="reveal" onclick={() => (docBlindRevealed = true)}>
        <Eye size={14} /> Открыть разбор, даты и подсветить улики
      </button>
    {:else}
      {#if b.moment}<div class="part"><span class="lbl">Характеристика момента</span><p>{@html h(b.moment)}</p></div>{/if}
      {#if b.about}<div class="part"><span class="lbl">Характеристика источника</span><p>{@html h(b.about)}</p></div>{/if}
      {#if b.clues?.length}
        <div class="part">
          <span class="lbl">По каким словам узнать</span>
          <ul class="clues">{#each b.clues as c, i (i)}<li>{@html h(c)}</li>{/each}</ul>
        </div>
      {/if}
      {#if b.questions?.length}
        <div class="part">
          <span class="lbl">Вопросы к документу — сначала ответьте сами</span>
          <ol class="qs">
            {#each b.questions as q, i (i)}
              <li>
                <p class="q">{@html h(q.q)}</p>
                {#if shown[i]}
                  <p class="a" transition:slide={{ duration: 170 }}>{@html h(q.a)}</p>
                {:else}
                  <button type="button" class="reveal" onclick={() => (shown[i] = true)}><Eye size={14} /> Показать ответ</button>
                {/if}
              </li>
            {/each}
          </ol>
        </div>
      {/if}
    {/if}

    {#if docProjectId}
      <div class="doc-foot">
        <button type="button" class="proj-btn" onclick={() => goWithReturn(`/course/projects?id=${encodeURIComponent(docProjectId)}`)}>
          <span>Пройти полный проект ({docYearSpan ? 50 : 45} б.)</span>
          <ArrowRight size={14} />
        </button>
      </div>
    {/if}
  </article>

{:else if b.type === 'debate'}
  <section class="blk debate">
    <span class="eyebrow"><Scale size={14} /> Спор историков</span>
    <p class="dq">{@html h(b.question)}</p>
    <div class="pos">
      {#each b.positions as p, i (i)}
        <div class="p" style:--k={i}>
          <p class="who">
            {#if p.person && kb.get(p.person)}<a class="ref" href="#/entity/{p.person}" data-ref={p.person}>{p.who}</a>{:else}{p.who}{/if}
            <span class="work"> · «{p.work}»{#if p.year}, {p.year}{/if}</span>
          </p>
          <p class="thesis">{@html h(p.thesis)}</p>
          <p class="proof"><span class="lbl">Чем доказывает</span> {@html h(p.argument)}</p>
        </div>
      {/each}
    </div>
    {#if b.note}<p class="note">{@html h(b.note)}</p>{/if}
  </section>

{:else if b.type === 'chain'}
  <figure class="blk chain">
    <div class="blk-top">
      {#if b.title}<span class="cap">{@html h(b.title)}</span>{:else}<span class="eyebrow">Цепочка причин</span>{/if}
      <div class="mode-switch" role="group" aria-label="Режим цепочки">
        <button type="button" class="mbtn" class:on={chainMode === 'read'} onclick={() => (chainMode = 'read')}>Схема</button>
        <button
          type="button"
          class="mbtn"
          class:on={chainMode === 'order'}
          onclick={() => {
            chainMode = 'order';
            chainPicked = [];
          }}
        >
          Собрать порядок
        </button>
      </div>
    </div>

    {#if chainMode === 'order'}
      <p class="hint-line">Нажимайте на звенья от первопричины к итогу ({chainPicked.length} из {b.steps.length}):</p>
      <div class="chain-pool">
        {#each chainQuiz as st (st.origIndex)}
          {@const pos = chainPicked.indexOf(st.origIndex)}
          {@const isSelected = pos !== -1}
          {@const isRightSpot = chainComplete && pos === st.origIndex}
          {@const isWrongSpot = chainComplete && pos !== st.origIndex}
          <button
            type="button"
            class="cstep"
            class:picked={isSelected}
            class:ok={isRightSpot}
            class:bad={isWrongSpot}
            onclick={() => pickChainStep(st.origIndex)}
          >
            <span class="cnum num"><span class="cn-t">{isSelected ? pos + 1 : '·'}</span></span>
            <span class="ctxt">
              <strong>{@html h(st.label)}</strong>
              {#if st.text}<small>{@html h(st.text)}</small>{/if}
            </span>
          </button>
        {/each}
      </div>
      {#if chainComplete}
        <div class="fb" class:ok={chainAllRight} class:bad={!chainAllRight} in:fly={{ y: 4, duration: 160 }}>
          {#if chainAllRight}
            <p><strong>Точно!</strong> Все причинно-следственные звенья выстроены в верной логике.</p>
          {:else}
            <p><strong>Есть перестановка:</strong> проверьте выделенные звенья или переключитесь на «Схему».</p>
          {/if}
        </div>
        <button type="button" class="reveal" onclick={() => (chainPicked = [])}><RotateCcw size={13} /> Собрать заново</button>
      {/if}
    {:else}
      <ol>
        {#each b.steps as s, i (i)}
          <li>
            <div class="step"><strong>{@html h(s.label)}</strong>{#if s.text}<span>{@html h(s.text)}</span>{/if}</div>
            {#if i < b.steps.length - 1}<span class="arrow" aria-hidden="true"><ArrowDown size={16} /></span>{/if}
          </li>
        {/each}
      </ol>
    {/if}
  </figure>

{:else if b.type === 'pitfalls'}
  <section class="blk pit">
    <div class="blk-top">
      <span class="eyebrow"><TriangleAlert size={14} /> Не путать</span>
      <div class="mode-switch" role="group" aria-label="Режим блока Не путать">
        <button type="button" class="mbtn" class:on={pitMode === 'read'} onclick={() => (pitMode = 'read')}>Памятка</button>
        <button
          type="button"
          class="mbtn"
          class:on={pitMode === 'quiz'}
          onclick={() => {
            pitMode = 'quiz';
            pitPicks = {};
          }}
        >
          Проверь себя
        </button>
      </div>
    </div>

    {#if pitMode === 'quiz'}
      {#each pitQuiz as pq (pq.index)}
        {@const pick = pitPicks[pq.index]}
        {@const done = pick !== undefined}
        <div class="pit-q">
          <p class="pit-clue">{@html h(pq.clue)}</p>
          <div class="pit-btns">
            <button
              type="button"
              class="chbtn"
              class:ok={done && pq.target === 'a'}
              class:bad={done && pick === 'a' && pq.target !== 'a'}
              onclick={() => (pitPicks = { ...pitPicks, [pq.index]: 'a' })}
            >
              {@html h(pq.a)}
            </button>
            <button
              type="button"
              class="chbtn"
              class:ok={done && pq.target === 'b'}
              class:bad={done && pick === 'b' && pq.target !== 'b'}
              onclick={() => (pitPicks = { ...pitPicks, [pq.index]: 'b' })}
            >
              {@html h(pq.b)}
            </button>
          </div>
          {#if done}
            <p class="how" transition:slide={{ duration: 160 }}>{@html h(pq.how)}</p>
          {/if}
        </div>
      {/each}
    {:else}
      {#each b.items as x, i (i)}
        <div class="pair">
          <div class="ab"><span>{@html h(x.a)}</span><EqualNot size={16} /><span>{@html h(x.b)}</span></div>
          <p class="how">{@html h(x.how)}</p>
        </div>
      {/each}
    {/if}
  </section>

{:else if b.type === 'numbers'}
  <figure class="blk nums">
    <figcaption class="cap"><ChartColumn size={15} /> {#if b.title}{@html h(b.title)}{:else}Цифры{/if}</figcaption>
    <div class="grid">
      {#each b.items as x, i (i)}<div class="n"><strong class="num">{x.value}</strong><span>{@html h(x.label)}</span></div>{/each}
    </div>
    <p class="concl">{@html h(b.conclusion)}</p>
  </figure>

{:else if b.type === 'argument' || b.type === 'essay-builder'}
  <section class="blk arg">
    <div class="blk-top">
      <span class="eyebrow"><Puzzle size={14} /> Конструктор задачи эссе</span>
      <div class="mode-switch" role="group" aria-label="Режим задачи эссе">
        <button type="button" class="mbtn" class:on={argMode === 'build'} onclick={() => (argMode = 'build')}>Собрать самому</button>
        <button type="button" class="mbtn" class:on={argMode === 'sample'} onclick={() => (argMode = 'sample')}>Образец</button>
      </div>
    </div>

    <p class="task"><span class="lbl">Задача</span> {@html h(b.task)}</p>
    <p class="th"><span class="lbl">Тезис</span> {@html h(b.thesis)}</p>

    {#if argMode === 'build' && essayPuzzle}
      {#if b.type === 'argument' && b.args.length > 1}
        <div class="arg-tabs">
          {#each b.args as _, idx (idx)}
            <button
              type="button"
              class="atab"
              class:on={argVariant === idx}
              onclick={() => {
                argVariant = idx;
                resetEssayPuzzle();
              }}
            >
              Аргумент {idx + 1}
            </button>
          {/each}
        </div>
      {/if}

      <p class="hint-line">
        Выберите <strong>{pluralN(essayPuzzle.expectedIds.length, WORDS.card)}</strong> по порядку логики <em>Факт → Анализ → Вывод</em> — и <strong>не берите ловушку ВсОШ</strong>:
      </p>

      <div class="eb-deck">
        {#each essayPuzzle.cards as card (card.id)}
          {@const pos = argSelected.indexOf(card.id)}
          {@const isSelected = pos !== -1}
          {@const isTrap = card.role === 'trap'}
          {@const showRight = argChecked && !isTrap && isSelected && pos === card.order}
          {@const showWarn = argChecked && !isTrap && isSelected && pos !== card.order}
          {@const showTrapHit = argChecked && isTrap && isSelected}
          {@const showMissed = argChecked && !isTrap && !isSelected}
          <button
            type="button"
            class="eb-card"
            class:selected={isSelected}
            class:ok={showRight}
            class:warn={showWarn || showMissed}
            class:bad={showTrapHit}
            onclick={() => toggleEssayCard(card.id)}
          >
            <span class="eb-num num"><span class="cn-t">{isSelected ? pos + 1 : '+'}</span></span>
            <span class="eb-body">
              {#if argChecked}
                <span class="tag {card.role === 'fact' ? 'f' : card.role === 'analysis' ? 'an' : card.role === 'view' ? 'v' : card.role === 'conclusion' ? 'c' : 'tr'}">
                  {ESSAY_ROLE_LABEL[card.role]}{card.order !== null ? ` · шаг ${card.order + 1}` : ''}
                </span>
              {/if}
              <span>{@html h(card.text)}</span>
              {#if argChecked && (isTrap || showWarn || showMissed)}
                <small class="eb-why">{card.why}</small>
              {/if}
            </span>
          </button>
        {/each}
      </div>

      <div class="eb-actions">
        <button
          type="button"
          class="eb-check"
          disabled={argSelected.length === 0}
          onclick={() => (argChecked = true)}
        >
          <Check size={14} /> Проверить сборку ({argSelected.length}/{essayPuzzle.expectedIds.length})
        </button>
        {#if argSelected.length > 0 || argChecked}
          <button type="button" class="reveal" onclick={resetEssayPuzzle}><RotateCcw size={13} /> Сбросить</button>
        {/if}
      </div>

      {#if essayEval}
        <div class="fb" class:ok={essayEval.ok} class:bad={!essayEval.ok} in:fly={{ y: 4, duration: 160 }}>
          <p>{essayEval.feedback}</p>
        </div>
        {#if essayEval.ok}
          <p class="th" in:fly={{ y: 4, duration: 160 }}><span class="lbl">Микровывод по задаче</span> {@html h(b.conclusion)}</p>
        {/if}
      {/if}
    {:else if b.type === 'argument'}
      <ol class="args">
        {#each b.args as a, i (i)}
          <li>
            <p><span class="tag f">Факт</span> {@html h(a.fact)}</p>
            <p><span class="tag an">Анализ</span> {@html h(a.analysis)}</p>
            {#if a.view}<p><span class="tag v">Точка зрения</span> {@html h(a.view)}</p>{/if}
            <p><span class="tag c">Вывод</span> {@html h(a.conclusion)}</p>
          </li>
        {/each}
      </ol>
      <p class="th"><span class="lbl">Микровывод по задаче</span> {@html h(b.conclusion)}</p>
    {:else}
      <ol class="args">
        {#each b.steps as st, i (i)}
          <li>
            <p>
              <span class="tag {st.role === 'fact' ? 'f' : st.role === 'analysis' ? 'an' : st.role === 'view' ? 'v' : 'c'}">{ESSAY_ROLE_LABEL[st.role]}</span>
              {@html h(st.text)}
            </p>
          </li>
        {/each}
      </ol>
      <p class="th"><span class="lbl">Микровывод по задаче</span> {@html h(b.conclusion)}</p>
    {/if}
  </section>

{:else if b.type === 'essay'}
  <section class="blk essay">
    <span class="eyebrow"><Quote size={14} /> Цитата для эссе: разбор</span>
    <blockquote class="paper">{b.quote}<footer>— {b.who}{#if b.work}, «{b.work}»{/if}</footer></blockquote>
    <p class="muted">Для каждого смыслового фрагмента выберите нейтральную олимпиадную задачу (с глагола, без готовой оценки):</p>
    <ol class="parts">
      {#each b.parts as p, i (i)}
        {@const choices = essayPartChoices[i] ?? []}
        {@const pick = essayPicked[i]}
        {@const done = pick !== undefined || essayShowAll}
        <li>
          <p class="part-q">«{p.part}»</p>
          <p><span class="lbl">Идея автора</span> {@html h(p.idea)}</p>
          {#if !done}
            <div class="eq-opts">
              {#each choices as ch, ci (ci)}
                <button
                  type="button"
                  class="eq-btn"
                  onclick={() => (essayPicked = { ...essayPicked, [i]: ci })}
                >
                  {ch.text}
                </button>
              {/each}
            </div>
          {:else}
            {@const chosen = pick !== undefined ? choices[pick] : undefined}
            {#if chosen && !chosen.neutral}
              <p class="mini-fb bad" in:fly={{ y: 3, duration: 150 }}><X size={13} /> {chosen.why}</p>
            {:else if chosen?.neutral}
              <p class="mini-fb ok" in:fly={{ y: 3, duration: 150 }}><Check size={13} /> {chosen.why}</p>
            {/if}
            <p class="t" in:fly={{ y: 3, duration: 150 }}><span class="lbl">Нейтральная задача</span> {@html h(p.task)}</p>
          {/if}
        </li>
      {/each}
    </ol>
    {#if essayShowAll || Object.keys(essayPicked).length >= b.parts.length}
      <p class="th" transition:slide={{ duration: 180 }}><span class="lbl">Проблема эссе</span> {@html h(b.problem)}</p>
    {:else}
      <button type="button" class="reveal" onclick={() => (essayShowAll = true)}><Eye size={14} /> Показать все задачи и проблему</button>
    {/if}
  </section>

{:else if b.type === 'system'}
  {@const stage = b.stages[sysStage] ?? b.stages[0]!}
  <section class="blk sys">
    <span class="eyebrow"><Layers size={14} /> Было → Стало</span>
    <p class="cap">{@html h(b.title)}</p>
    <div class="sys-tabs" role="tablist">
      {#each b.stages as st, i (i)}
        <button
          type="button"
          role="tab"
          aria-selected={sysStage === i}
          class="stab"
          class:on={sysStage === i}
          onclick={() => (sysStage = i)}
        >
          <span>{st.label}</span>
          {#if st.period}<small>{st.period}</small>{/if}
        </button>
      {/each}
    </div>
    {#key sysStage}
      <div class="sys-stage" in:fly={{ y: 6, duration: 180 }}>
        <p class="sys-sum">{@html h(stage.summary)}</p>
        <div class="sys-nodes">
          {#each stage.nodes as node, ni (ni)}
            <div class="snode">
              <strong>{@html h(node.title)}</strong>
              <p class="srole">{@html h(node.role)}</p>
              {#if node.weak}
                <p class="sweak"><strong>Ограничение:</strong> {@html h(node.weak)}</p>
              {/if}
            </div>
          {/each}
        </div>
      </div>
    {/key}
    {#if b.note}<p class="note">{@html h(b.note)}</p>{/if}
  </section>

{:else if b.type === 'source-compare'}
  <section class="blk cmp">
    <span class="eyebrow"><GitCompareArrows size={14} /> Сопоставление источников</span>
    <p class="cap">{@html h(b.title)}</p>
    {#if !b.practice}<p class="cmp-q">{@html h(b.question)}</p>{/if}
    <div class="cmp-grid">
      {#each b.sources as s, i (i)}
        <div class="cmp-card">
          <div class="cmp-h">
            <strong>{s.label}</strong>
            {#if s.author || s.date}<small class="muted">{[s.author, s.date].filter(Boolean).join(' · ')}</small>{/if}
          </div>
          <blockquote class="paper">{s.excerpt}</blockquote>
        </div>
      {/each}
    </div>
    {#if b.practice}
      {#key b}
        <p class="cmp-q">{@html h(b.question)}</p>
        <label class="cmp-practice">
          <span>Ваш ответ</span>
          <textarea rows={3} maxlength={600} autocomplete="off"></textarea>
        </label>
        <p class="cmp-practice-note">Можно пропустить или ответить устно. Баллы не начисляются, черновик исчезнет при выходе из урока.</p>
        <details class="cmp-self-check">
          <summary>Показать пример и самопроверку</summary>
          <div class="cmp-ans">
            <p><span class="lbl">Пример ответа</span> {@html h(b.facts)}</p>
            <p><span class="lbl">Как себя проверить</span> {@html h(b.bias)}</p>
          </div>
        </details>
      {/key}
    {:else if cmpRevealed}
      <div class="cmp-ans" transition:slide={{ duration: 200 }}>
        <p><span class="lbl">Что совпадает (факты)</span> {@html h(b.facts)}</p>
        <p><span class="lbl">Где позиция и предвзятость авторов</span> {@html h(b.bias)}</p>
      </div>
    {:else}
      <button type="button" class="reveal" onclick={() => (cmpRevealed = true)}>
        <Eye size={14} /> Сравнить и открыть разбор
      </button>
    {/if}
  </section>

{:else if b.type === 'map' && inlineMap}
  <section class="blk imap">
    <div class="blk-top">
      <span class="eyebrow"><MapIcon size={14} /> Карта в уроке</span>
      <div class="mode-switch" role="group" aria-label="Режим карты">
        <button type="button" class="mbtn" class:on={mapMode === 'explore'} onclick={() => (mapMode = 'explore')}>
          Разбор
        </button>
        <button type="button" class="mbtn" class:on={mapMode === 'quiz'} onclick={startInlineMapQuiz}>
          Найди точку
        </button>
      </div>
    </div>
    <p class="cap">{b.title ?? inlineMap.title} <span class="muted small-span">·&nbsp;{inlineMap.span}</span></p>
    {#if b.task && mapMode === 'explore'}<p class="hint-line">{@html h(b.task)}</p>{/if}

    {#if mapMode === 'quiz'}
      {#if mapQuizDone}
        <div class="fb" class:ok={mapQuizHits >= Math.ceil(mapQuizQueue.length * 0.66)} class:bad={mapQuizHits < Math.ceil(mapQuizQueue.length * 0.66)}>
          <p><strong>Готово:</strong> найдено {mapQuizHits} из {mapQuizQueue.length}.</p>
        </div>
      {:else if mapQuizTarget}
        <div class="imap-ask">
          <Target size={15} />
          <span class="grow">
            <strong>Точка {mapQuizIdx + 1} из {mapQuizQueue.length}:</strong> {mapQuizTarget.prompt}
          </span>
        </div>
      {/if}
    {/if}

    <MapCanvas
      map={inlineMap}
      blind={mapMode === 'quiz'}
      selectedId={mapMode === 'explore' ? (mapSelectedPoint?.id ?? null) : null}
      correctId={mapMode === 'quiz' && mapQuizPicked ? (mapQuizTarget?.id ?? null) : null}
      wrongId={mapMode === 'quiz' && mapQuizPicked && mapQuizPicked !== mapQuizTarget?.id ? mapQuizPicked : null}
      interactive={mapMode === 'explore' || !mapQuizPicked}
      showLegend={mapMode === 'explore'}
      onselect={pickInlineMapPoint}
    />

    {#if mapMode === 'explore' && mapSelectedPoint}
      <div class="imap-pt">
        <div class="imap-pt-h">
          <span class="imap-num num"><span class="cn-t">{mapSelectedPoint.num}</span></span>
          <strong>
            {#if mapSelectedPoint.entityId && kb.get(mapSelectedPoint.entityId)}
              <a class="ref" href="#/entity/{mapSelectedPoint.entityId}" data-ref={mapSelectedPoint.entityId}>{mapSelectedPoint.label}</a>
            {:else}
              {mapSelectedPoint.label}
            {/if}
          </strong>
          {#if mapSelectedPoint.year}<span class="muted num">{mapSelectedPoint.year}</span>{/if}
        </div>
        <p>{mapSelectedPoint.note}</p>
      </div>
    {:else if mapMode === 'quiz' && mapQuizPicked && mapQuizTarget && !mapQuizDone}
      <div class="fb" class:ok={mapQuizPicked === mapQuizTarget.id} class:bad={mapQuizPicked !== mapQuizTarget.id} in:fly={{ y: 4, duration: 160 }}>
        <p>
          <strong>{mapQuizPicked === mapQuizTarget.id ? 'Верно!' : `Это точка №${mapQuizTarget.num}: ${mapQuizTarget.label}.`}</strong>
          {' '}{mapQuizTarget.note}
        </p>
        <button type="button" class="act-btn on" onclick={nextInlineMapStep}>
          {mapQuizIdx + 1 < mapQuizQueue.length ? 'Следующая точка' : 'Итог'} <ArrowRight size={13} />
        </button>
      </div>
    {:else if mapMode === 'quiz' && mapQuizDone}
      <div class="imap-foot">
        <button type="button" class="act-btn" onclick={startInlineMapQuiz}><RotateCcw size={13} /> Ещё раз</button>
      </div>
    {/if}

    <div class="doc-foot">
      <button type="button" class="proj-btn" onclick={() => goWithReturn(`/maps?map=${encodeURIComponent(inlineMap.id)}&mode=${isCourseMap ? 'atlas' : 'blind'}`)}>
        <Compass size={14} />
        <span>{isCourseMap ? 'Открыть в Атласе' : 'Открыть в Атласе / Слепой схеме'}</span>
        <ArrowRight size={14} />
      </button>
    </div>
  </section>

{:else if b.type === 'decision'}
  <section class="blk dec">
    <div class="blk-top">
      <span class="eyebrow"><GitFork size={14} /> Развилка до спойлера</span>
      {#if b.role}<span class="dec-role">{b.role}</span>{/if}
    </div>
    {#if b.title}<p class="cap">{@html h(b.title)}</p>{/if}
    <p class="dec-setup">{@html h(b.setup)}</p>

    <div class="dec-opts">
      {#each b.options as opt, oi (oi)}
        {@const chosen = decPicked === oi}
        {@const revealed = decPicked !== null}
        <button
          type="button"
          class="dec-opt"
          class:chosen
          class:hist={revealed && !!opt.historical}
          class:dim={revealed && !chosen && !opt.historical}
          onclick={() => {
            decPicked = oi;
            haptic(opt.historical ? 'success' : 'tap');
          }}
        >
          <span class="dec-idx num"><span class="cn-t">{oi + 1}</span></span>
          <span class="dec-body">
            <strong>{@html h(opt.label)}</strong>
            {#if revealed && (chosen || opt.historical)}
              <small class="dec-con" transition:slide={{ duration: 180 }}>
                {#if opt.historical}<span class="dec-tag">Исторический путь</span> {/if}
                {@html h(opt.consequence)}
              </small>
            {/if}
          </span>
        </button>
      {/each}
    </div>

    {#if decPicked !== null}
      <div class="dec-truth" transition:slide={{ duration: 200 }}>
        <span class="lbl">Как было на самом деле</span>
        <p>{@html h(b.truth)}</p>
        <button type="button" class="quiet-link" onclick={() => (decPicked = null)}>
          <RotateCcw size={12} /> Попробовать другой выбор
        </button>
      </div>
    {/if}
  </section>
{/if}

<style>
  .blk { margin: var(--sp-4) 0; font-size: var(--text-sm); line-height: 1.54; }
  .blk-top { display: flex; align-items: center; justify-content: space-between; gap: var(--sp-2); flex-wrap: wrap; }
  .eyebrow { display: inline-flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--c); }
  .cap { display: flex; align-items: center; gap: 6px; margin: 0; font-weight: 700; font-size: var(--text-md); color: var(--ink); line-height: 1.32; }
  .lbl { display: inline-block; font-size: 11px; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; color: var(--ink-3); margin-right: 4px; }
  .note { margin: var(--sp-2) 0 0; color: var(--ink-2); font-size: var(--text-xs); line-height: 1.48; }
  .muted { color: var(--ink-2); }
  .hint-line { font-size: var(--text-xs); color: var(--ink-2); line-height: 1.45; }
  p { margin: 0; }

  .mode-switch {
    display: inline-flex;
    flex-wrap: wrap;
    max-width: 100%;
    min-width: 0;
    align-items: center;
    padding: 3px;
    border-radius: var(--r-md);
    background: var(--surface-2);
    border: 1px solid var(--line);
    gap: 2px;
  }
  .mbtn {
    border: 0;
    background: none;
    color: var(--ink-2);
    font: inherit;
    font-size: var(--text-xs);
    font-weight: 650;
    padding: 5px 10px;
    min-height: 44px;
    max-width: 100%;
    border-radius: calc(var(--r-md) - 3px);
    cursor: pointer;
    white-space: normal;
    transition: background-color 160ms ease, color 160ms ease, box-shadow 160ms ease;
  }
  .mbtn.on { background: var(--surface); color: var(--ink); box-shadow: 0 1px 3px rgba(48, 34, 18, 0.1); }

  .act-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 11px;
    border-radius: var(--r-md);
    border: 1px solid color-mix(in srgb, var(--c) 32%, var(--line));
    background: color-mix(in srgb, var(--c) 6%, var(--surface));
    color: var(--c);
    font: inherit;
    font-size: var(--text-xs);
    font-weight: 650;
    cursor: pointer;
    transition: background-color 160ms ease, border-color 160ms ease, transform 140ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  .act-btn:active { transform: scale(0.97); }
  .act-btn.on { background: var(--c); border-color: var(--c); color: #fff; }
  .quiet-link {
    align-self: flex-start;
    border: 0;
    background: none;
    padding: 2px 0;
    color: var(--ink-3);
    font: inherit;
    font-size: var(--text-xs);
    text-decoration: underline;
    text-underline-offset: 3px;
    cursor: pointer;
  }

  /* Table */
  .table { margin-inline: 0; }
  .scroll { overflow-x: auto; border-radius: var(--r-lg); border: 1px solid var(--line); margin-top: var(--sp-2); box-shadow: var(--shadow-1); }
  table { border-collapse: collapse; width: 100%; min-width: calc(var(--cols) * 108px); background: var(--surface); }
  th, td { padding: 10px 12px; text-align: left; vertical-align: top; border-bottom: 1px solid var(--line); }
  th { background: color-mix(in srgb, var(--c) 9%, var(--surface)); font-weight: 700; font-size: var(--text-xs); letter-spacing: 0.02em; }
  td:first-child { font-weight: 650; }
  tbody tr:last-child td { border-bottom: 0; }

  /* Document */
  .doc {
    padding: var(--sp-4);
    border-radius: var(--r-lg);
    background: var(--surface);
    border: 1px solid var(--line);
    box-shadow: var(--shadow-1);
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  .doc-head { display: flex; flex-direction: column; gap: 3px; }
  .doc-t { margin: 0; font-family: var(--font-display); font-size: var(--text-lg); line-height: 1.25; }
  .meta { color: var(--ink-3); font-size: var(--text-xs); }
  .genre { padding: 8px 12px; border-radius: var(--r-md); background: color-mix(in srgb, var(--c) 7%, var(--surface-2)); font-size: var(--text-xs); line-height: 1.45; }
  .genre-bar { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
  .genre-panel {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px;
    border-radius: var(--r-md);
    background: var(--surface-2);
    border: 1px solid var(--line);
  }
  .paper {
    margin: 0;
    padding: 14px 16px;
    border: 1px solid color-mix(in srgb, var(--gold) 30%, var(--line));
    border-radius: var(--r-md);
    background: color-mix(in srgb, var(--gold) 6%, var(--surface-2));
    font-family: var(--font-read);
    font-size: var(--text-md, 1rem);
    line-height: 1.65;
    white-space: pre-line;
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.35);
  }
  .paper footer { margin-top: var(--sp-2); font-size: var(--text-sm); font-family: var(--font-ui); color: var(--ink-2); text-align: right; }
  .part { display: flex; flex-direction: column; gap: 4px; }
  .clues { margin: 0; padding-left: 1.1em; display: flex; flex-direction: column; gap: 3px; }
  .qs { margin: 0; padding-left: 1.2em; display: flex; flex-direction: column; gap: var(--sp-2); }
  .q { font-weight: 650; }
  .a { margin-top: 6px; padding: 8px 12px; border-radius: var(--r-md); background: color-mix(in srgb, var(--success) 10%, var(--surface)); }
  .reveal {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    align-self: flex-start;
    margin-top: 4px;
    padding: 7px 13px;
    border-radius: var(--r-md);
    border: 1px solid var(--line-strong);
    background: var(--surface);
    color: var(--c);
    font: inherit;
    font-size: var(--text-xs);
    font-weight: 650;
    cursor: pointer;
    transition: border-color 160ms ease, background-color 160ms ease, transform 140ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  .reveal:hover { border-color: var(--c); background: color-mix(in srgb, var(--c) 5%, var(--surface)); }
  .reveal:active { transform: scale(0.98); }
  .genre-grid { display: grid; grid-template-columns: 1fr; gap: 6px; }
  @media (min-width: 560px) { .genre-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  .gopt {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 9px 11px;
    border-radius: var(--r-md);
    border: 1px solid var(--line);
    background: var(--surface);
    color: var(--ink);
    text-align: left;
    font: inherit;
    cursor: pointer;
    transition: border-color 160ms ease, background-color 160ms ease, transform 140ms ease;
  }
  .gopt:hover { border-color: color-mix(in srgb, var(--c) 45%, var(--line)); }
  .gopt:active { transform: scale(0.985); }
  .gopt strong { font-size: var(--text-sm); }
  .gopt small { font-size: var(--text-xs); color: var(--ink-2); line-height: 1.32; }
  .gopt.ok { border-color: var(--success); background: color-mix(in srgb, var(--success) 12%, var(--surface)); }
  .gopt.bad { border-color: var(--danger); background: color-mix(in srgb, var(--danger) 10%, var(--surface)); }
  .doc-foot { display: flex; justify-content: flex-end; padding-top: 8px; border-top: 1px solid var(--line); }
  .proj-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border: 0;
    background: none;
    color: var(--c);
    font: inherit;
    font-size: var(--text-xs);
    font-weight: 700;
    padding: 4px 2px;
    cursor: pointer;
    transition: gap 160ms ease;
  }
  .proj-btn:hover { gap: 9px; }

  /* Shared feedback */
  .fb { padding: 9px 13px; border-radius: var(--r-md); font-size: var(--text-sm); line-height: 1.48; }
  .fb.ok { background: color-mix(in srgb, var(--success) 12%, var(--surface)); border: 1px solid color-mix(in srgb, var(--success) 38%, transparent); color: var(--ink); }
  .fb.bad { background: color-mix(in srgb, var(--danger) 10%, var(--surface)); border: 1px solid color-mix(in srgb, var(--danger) 35%, transparent); color: var(--ink); }
  .mini-fb { display: inline-flex; align-items: center; gap: 5px; font-size: var(--text-xs); font-weight: 600; margin-top: 4px; }
  .mini-fb.ok { color: var(--success); }
  .mini-fb.bad { color: var(--danger); }

  /* Debate (clean editorial historiographical cards) */
  .debate {
    padding: var(--sp-4);
    border-radius: var(--r-lg);
    background: var(--surface);
    border: 1px solid var(--line);
    box-shadow: var(--shadow-1);
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  .dq { font-family: var(--font-display); font-weight: 700; font-size: var(--text-lg); line-height: 1.28; }
  .pos { display: flex; flex-direction: column; gap: var(--sp-2); }
  .p {
    padding: 13px 15px;
    border-radius: var(--r-md);
    border: 1px solid var(--line);
    background: var(--surface-2);
    display: flex;
    flex-direction: column;
    gap: 5px;
  }
  .who { font-weight: 700; font-size: var(--text-sm); }
  .work { font-weight: 400; color: var(--ink-3); font-size: var(--text-xs); }
  .thesis { font-family: var(--font-read); font-size: var(--text-md, 1rem); line-height: 1.5; }
  .proof { color: var(--ink-2); font-size: var(--text-xs); line-height: 1.48; }
  .chbtn {
    padding: 7px 11px;
    border-radius: var(--r-md);
    border: 1px solid var(--line-strong);
    background: var(--surface-2);
    color: var(--ink);
    font: inherit;
    font-size: var(--text-xs);
    font-weight: 650;
    cursor: pointer;
    text-align: left;
    transition: border-color 150ms ease, background-color 150ms ease, transform 140ms ease;
  }
  .chbtn:active { transform: scale(0.98); }
  .chbtn.ok { border-color: var(--success); background: color-mix(in srgb, var(--success) 15%, var(--surface)); color: var(--ink); }
  .chbtn.bad { border-color: var(--danger); background: color-mix(in srgb, var(--danger) 12%, var(--surface)); color: var(--ink); }

  /* Chain */
  .chain { display: flex; flex-direction: column; gap: var(--sp-2); }
  .chain ol { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; align-items: stretch; }
  .chain li { display: flex; flex-direction: column; align-items: center; }
  .step {
    width: 100%;
    padding: 11px 14px;
    border-radius: var(--r-md);
    background: var(--surface);
    border: 1px solid var(--line);
    box-shadow: var(--shadow-1);
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .step span { color: var(--ink-2); font-size: var(--text-xs); }
  .arrow { color: var(--c); line-height: 0; padding: 4px 0; opacity: 0.7; }
  .chain-pool { display: flex; flex-direction: column; gap: 7px; }
  .cstep {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 10px 12px;
    border-radius: var(--r-md);
    border: 1px solid var(--line);
    background: var(--surface);
    color: var(--ink);
    font: inherit;
    text-align: left;
    cursor: pointer;
    transition: border-color 160ms ease, background-color 160ms ease, transform 140ms ease;
  }
  .cstep:active { transform: scale(0.99); }
  .cstep.picked { border-color: var(--c); background: color-mix(in srgb, var(--c) 8%, var(--surface)); }
  .cstep.ok { border-color: var(--success); background: color-mix(in srgb, var(--success) 12%, var(--surface)); }
  .cstep.bad { border-color: var(--danger); background: color-mix(in srgb, var(--danger) 10%, var(--surface)); }
  .cnum {
    width: 24px;
    height: 24px;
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
    color: var(--ink-2);
  }
  .cstep.picked .cnum { background: var(--c); color: #fff; }
  .cstep.ok .cnum { background: var(--success); color: #fff; }
  .cstep.bad .cnum { background: var(--danger); color: #fff; }
  .ctxt { display: flex; flex-direction: column; gap: 2px; }
  .ctxt small { font-size: var(--text-xs); color: var(--ink-2); }

  /* Pitfalls */
  .pit {
    padding: var(--sp-4);
    border-radius: var(--r-lg);
    background: color-mix(in srgb, var(--warning) 6%, var(--surface));
    border: 1px solid color-mix(in srgb, var(--warning) 28%, var(--line));
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  .pit .eyebrow { color: var(--warning); }
  .pair { display: flex; flex-direction: column; gap: 3px; }
  .pair + .pair { padding-top: var(--sp-2); border-top: 1px solid color-mix(in srgb, var(--warning) 18%, var(--line)); }
  .ab { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 8px; font-weight: 650; }
  .ab :global(svg) { color: var(--warning); }
  .how { color: var(--ink-2); margin-top: 2px; font-size: var(--text-xs); line-height: 1.48; }
  .pit-q { display: flex; flex-direction: column; gap: 8px; padding: 11px 12px; border-radius: var(--r-md); background: var(--surface); border: 1px solid var(--line); }
  .pit-clue { font-family: var(--font-read); }
  .pit-btns { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }

  /* Numbers */
  .nums { display: flex; flex-direction: column; gap: var(--sp-2); }
  .nums .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: var(--sp-2); }
  .n {
    padding: 12px 14px;
    border-radius: var(--r-md);
    background: var(--surface);
    border: 1px solid var(--line);
    box-shadow: var(--shadow-1);
    display: flex;
    flex-direction: column;
    gap: 3px;
  }
  .n strong { font-family: var(--font-display); font-size: var(--text-xl); color: var(--c); line-height: 1.1; }
  .n span { color: var(--ink-2); font-size: var(--text-xs); }
  .concl { font-weight: 650; }

  /* Essay builder & argument */
  section.arg, section.essay { display: flex; flex-direction: column; gap: var(--sp-3); }
  section.arg {
    padding: var(--sp-4);
    border-radius: var(--r-lg);
    border: 1px solid color-mix(in srgb, var(--c) 26%, var(--line));
    background: color-mix(in srgb, var(--c) 3%, var(--surface));
    box-shadow: var(--shadow-1);
  }
  .task, .th { font-weight: 600; line-height: 1.48; }
  .arg-tabs { display: flex; gap: 6px; }
  .atab { border: 1px solid var(--line); background: var(--surface); color: var(--ink-2); border-radius: var(--r-md); padding: 5px 11px; font: inherit; font-size: var(--text-xs); font-weight: 650; cursor: pointer; transition: border-color 150ms ease, color 150ms ease; }
  .atab.on { border-color: var(--c); color: var(--c); background: color-mix(in srgb, var(--c) 9%, var(--surface)); }
  .eb-deck { display: flex; flex-direction: column; gap: 7px; }
  .eb-card {
    display: flex;
    align-items: flex-start;
    gap: 11px;
    width: 100%;
    padding: 11px 13px;
    border-radius: var(--r-md);
    border: 1px solid var(--line);
    background: var(--surface);
    color: var(--ink);
    font: inherit;
    font-size: var(--text-sm);
    line-height: 1.46;
    text-align: left;
    cursor: pointer;
    transition: border-color 160ms ease, background-color 160ms ease, transform 140ms ease, box-shadow 160ms ease;
  }
  @media (hover: hover) {
    .eb-card:hover { border-color: color-mix(in srgb, var(--c) 45%, var(--line)); box-shadow: var(--shadow-1); }
  }
  .eb-card:active { transform: scale(0.99); }
  .eb-card.selected { border-color: var(--c); background: color-mix(in srgb, var(--c) 7%, var(--surface)); }
  .eb-card.ok { border-color: var(--success); background: color-mix(in srgb, var(--success) 11%, var(--surface)); }
  .eb-card.warn { border-color: var(--warning); background: color-mix(in srgb, var(--warning) 10%, var(--surface)); }
  .eb-card.bad { border-color: var(--danger); background: color-mix(in srgb, var(--danger) 11%, var(--surface)); }
  .eb-num {
    width: 24px;
    height: 24px;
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
    color: var(--ink-2);
    margin-top: 1px;
    transition: background-color 160ms ease, color 160ms ease;
  }
  .eb-card.selected .eb-num { background: var(--c); color: #fff; }
  .eb-card.ok .eb-num { background: var(--success); color: #fff; }
  .eb-card.bad .eb-num { background: var(--danger); color: #fff; }
  .eb-body { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
  .eb-why { font-size: var(--text-xs); color: var(--ink-2); }
  .eb-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .eb-check {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 8px 15px;
    border-radius: var(--r-md);
    border: 0;
    background: var(--c);
    color: #fff;
    font: inherit;
    font-size: var(--text-xs);
    font-weight: 700;
    cursor: pointer;
    transition: opacity 150ms ease, transform 140ms ease;
  }
  .eb-check:active:not(:disabled) { transform: scale(0.98); }
  .eb-check:disabled { opacity: 0.45; cursor: default; }
  .args { margin: 0; padding-left: 1.2em; display: flex; flex-direction: column; gap: var(--sp-2); }
  .args li { display: flex; flex-direction: column; gap: 3px; }
  .tag { display: inline-block; align-self: flex-start; padding: 2px 7px; border-radius: 6px; font-size: 11px; font-weight: 700; color: #fff; }
  .tag.f { background: var(--info); }
  .tag.an { background: var(--c); }
  .tag.v { background: var(--gold); color: var(--ink); }
  .tag.c { background: var(--success); }
  .tag.tr { background: var(--danger); }

  /* Quote essay */
  section.essay {
    padding: var(--sp-4);
    border-radius: var(--r-lg);
    background: var(--surface);
    border: 1px solid var(--line);
    box-shadow: var(--shadow-1);
  }
  .parts { margin: 0; padding-left: 1.2em; display: flex; flex-direction: column; gap: var(--sp-3); }
  .parts li { display: flex; flex-direction: column; gap: 5px; }
  .part-q { font-family: var(--font-read); font-style: italic; font-size: var(--text-md); }
  .eq-opts { display: flex; flex-direction: column; gap: 6px; margin-top: 2px; }
  .eq-btn {
    padding: 8px 12px;
    border-radius: var(--r-md);
    border: 1px solid var(--line);
    background: var(--surface-2);
    color: var(--ink);
    font: inherit;
    font-size: var(--text-xs);
    text-align: left;
    line-height: 1.4;
    cursor: pointer;
    transition: border-color 150ms ease, background-color 150ms ease, transform 140ms ease;
  }
  .eq-btn:hover { border-color: var(--c); background: var(--surface); }
  .eq-btn:active { transform: scale(0.99); }
  .t { padding: 8px 11px; border-radius: var(--r-md); background: color-mix(in srgb, var(--success) 10%, var(--surface)); }

  /* System («Было → Стало») — clean always-visible nodes */
  .sys {
    padding: var(--sp-4);
    border-radius: var(--r-lg);
    background: var(--surface);
    border: 1px solid var(--line);
    box-shadow: var(--shadow-1);
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  .sys-tabs { display: flex; gap: 8px; flex-wrap: wrap; }
  .stab {
    display: flex;
    flex-direction: column;
    gap: 1px;
    padding: 8px 13px;
    border-radius: var(--r-md);
    border: 1px solid var(--line);
    background: var(--surface-2);
    color: var(--ink-2);
    font: inherit;
    font-size: var(--text-xs);
    font-weight: 700;
    text-align: left;
    cursor: pointer;
    transition: border-color 160ms ease, background-color 160ms ease, color 160ms ease, transform 140ms ease;
  }
  .stab:active { transform: scale(0.98); }
  .stab small { font-weight: 500; opacity: 0.8; }
  .stab.on {
    border-color: var(--c);
    background: color-mix(in srgb, var(--c) 10%, var(--surface));
    color: var(--ink);
    box-shadow: var(--shadow-1);
  }
  .sys-stage { display: flex; flex-direction: column; gap: var(--sp-2); }
  .sys-sum { font-size: var(--text-sm); color: var(--ink-2); line-height: 1.5; }
  .sys-nodes { display: grid; grid-template-columns: 1fr; gap: 8px; }
  @media (min-width: 560px) { .sys-nodes { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  .snode {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 12px 14px;
    border-radius: var(--r-md);
    border: 1px solid var(--line);
    background: var(--surface-2);
    color: var(--ink);
  }
  .snode strong { font-size: var(--text-sm); line-height: 1.3; }
  .srole { font-size: var(--text-xs); color: var(--ink-2); line-height: 1.46; }
  .sweak {
    margin-top: 4px;
    padding-top: 6px;
    border-top: 1px solid color-mix(in srgb, var(--warning) 24%, var(--line));
    font-size: var(--text-xs);
    color: var(--warning);
    line-height: 1.44;
  }
  .sweak strong { font-size: var(--text-xs); font-weight: 700; }

  /* Source-compare («Сопоставление источников») */
  .cmp {
    padding: var(--sp-4);
    border-radius: var(--r-lg);
    background: var(--surface);
    border: 1px solid var(--line);
    box-shadow: var(--shadow-1);
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  .cmp .cap { font-family: var(--font-display); font-size: var(--text-lg); line-height: 1.28; }
  .cmp-q { font-size: var(--text-sm); color: var(--ink-2); line-height: 1.48; }
  .cmp-grid { display: grid; grid-template-columns: 1fr; gap: var(--sp-3); }
  @media (min-width: 640px) { .cmp-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  .cmp-card { display: flex; flex-direction: column; gap: 7px; }
  .cmp-h { display: flex; flex-direction: column; gap: 2px; font-size: var(--text-xs); }
  .cmp-h strong { font-size: var(--text-sm); color: var(--ink); }
  .cmp-practice {
    display: grid;
    gap: var(--sp-2);
    min-width: 0;
    font: 600 var(--text-sm)/1.4 var(--font-ui);
    color: var(--ink);
  }
  .cmp-practice textarea {
    display: block;
    box-sizing: border-box;
    width: 100%;
    min-width: 0;
    padding: var(--sp-2) var(--sp-3);
    resize: vertical;
    font: 400 max(16px, var(--text-sm))/1.5 var(--font-ui);
    color: var(--ink);
    background: var(--surface-2);
    border: 1px solid var(--ink-2);
    border-radius: var(--r-md);
  }
  .cmp-practice textarea:focus-visible,
  .cmp-self-check summary:focus-visible { outline: 2px solid currentColor; outline-offset: 3px; }
  .cmp-practice-note { margin: 0; font-size: var(--text-xs); color: var(--ink-2); }
  .cmp-self-check summary {
    display: list-item;
    min-height: 44px;
    box-sizing: border-box;
    padding: var(--sp-2) var(--sp-3);
    font: 600 var(--text-sm)/1.45 var(--font-ui);
    color: var(--ink);
    background: var(--surface-2);
    border: 1px solid var(--line);
    border-radius: var(--r-md);
    cursor: pointer;
  }
  .cmp-self-check[open] .cmp-ans { margin-top: var(--sp-2); }
  .cmp-ans {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px 14px;
    border-radius: var(--r-md);
    background: color-mix(in srgb, var(--c) 6%, var(--surface-2));
    border: 1px solid color-mix(in srgb, var(--c) 20%, var(--line));
  }

  /* Blind WSOSh mode inside document block */
  .blind-head { display: flex; }
  .blind-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 10px;
    border-radius: var(--r-md);
    font-size: var(--text-xs);
    font-weight: 600;
    color: var(--c);
    background: color-mix(in srgb, var(--c) 9%, var(--surface-2));
    border: 1px dashed color-mix(in srgb, var(--c) 35%, var(--line));
  }
  .clue-hl {
    background: color-mix(in srgb, var(--gold) 30%, transparent);
    color: var(--ink);
    padding: 0 3px;
    border-radius: 4px;
  }

  /* Embedded historical map block */
  .imap {
    padding: 14px 16px;
    border-radius: var(--r-lg);
    background: var(--surface);
    border: 1px solid var(--line);
    box-shadow: var(--shadow-1);
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  .imap .cap { display: block; }
  .small-span { font-weight: 500; font-size: var(--text-xs); overflow-wrap: normal; word-break: normal; }
  .imap-ask {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 10px 12px;
    border-radius: var(--r-md);
    background: color-mix(in srgb, var(--c) 8%, var(--surface-2));
    border: 1px solid color-mix(in srgb, var(--c) 26%, var(--line));
    font-size: var(--text-xs);
    line-height: 1.45;
  }
  .imap-ask :global(svg) { color: var(--c); flex: none; margin-top: 2px; }
  .imap-pt {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 10px 12px;
    border-radius: var(--r-md);
    background: var(--surface-2);
    border: 1px solid var(--line);
    font-size: var(--text-xs);
    line-height: 1.48;
  }
  .imap-pt-h { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
  .imap-num {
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
    background: var(--c);
    color: #fff;
  }
  .imap-foot { display: flex; gap: 8px; }

  /* Historical dilemma (`decision`) block */
  .dec {
    padding: 14px 16px;
    border-radius: var(--r-lg);
    background: linear-gradient(155deg, var(--surface) 0%, color-mix(in srgb, var(--c) 5%, var(--surface-2)) 100%);
    border: 1px solid color-mix(in srgb, var(--c) 28%, var(--line));
    box-shadow: var(--shadow-1);
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  .dec-role {
    font-size: 11px;
    font-weight: 650;
    padding: 3px 9px;
    border-radius: var(--r-full);
    background: var(--surface-2);
    border: 1px solid var(--line);
    color: var(--ink-2);
  }
  .dec-setup { font-size: var(--text-sm); color: var(--ink); line-height: 1.52; }
  .dec-opts { display: flex; flex-direction: column; gap: 8px; }
  .dec-opt {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    width: 100%;
    text-align: left;
    padding: 10px 12px;
    border-radius: var(--r-md);
    border: 1.5px solid var(--line);
    background: var(--surface);
    color: var(--ink);
    font: inherit;
    cursor: pointer;
    transition: border-color 160ms ease, background-color 160ms ease, opacity 160ms ease;
  }
  .dec-opt:hover { border-color: color-mix(in srgb, var(--c) 48%, var(--line)); }
  .dec-opt.chosen {
    border-color: var(--c);
    background: color-mix(in srgb, var(--c) 8%, var(--surface));
  }
  .dec-opt.hist {
    border-color: var(--success);
    background: color-mix(in srgb, var(--success) 8%, var(--surface));
  }
  .dec-opt.dim { opacity: 0.62; }
  .dec-idx {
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
    color: var(--ink-2);
    border: 1px solid var(--line);
  }
  .dec-opt.chosen .dec-idx { background: var(--c); color: #fff; border-color: var(--c); }
  .dec-opt.hist .dec-idx { background: var(--success); color: #fff; border-color: var(--success); }
  .dec-body { display: flex; flex-direction: column; gap: 5px; min-width: 0; flex: 1; }
  .dec-body strong { font-size: var(--text-sm); line-height: 1.38; font-weight: 600; }
  .dec-con { font-size: var(--text-xs); color: var(--ink-2); line-height: 1.46; }
  .dec-tag {
    display: inline-block;
    padding: 1px 6px;
    border-radius: 5px;
    background: var(--success-soft);
    color: var(--success);
    font-weight: 700;
    font-size: 10px;
    margin-right: 4px;
  }
  .dec-truth {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 12px 14px;
    border-radius: var(--r-md);
    background: var(--surface-2);
    border: 1px solid var(--line);
  }
</style>
