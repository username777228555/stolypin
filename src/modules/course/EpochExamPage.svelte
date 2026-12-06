<script lang="ts">
  /**
   * «Рубежный зачёт эпохи» — optional, skippable, full-weight olympiad checkpoint at the end of an epoch:
   *  - 18 fresh non-repeating questions across olympiad formats (dates, persons, terms, chronology, culture, matching)
   *  - Up to 2 fresh blind primary sources from the epoch (genre by purpose + trap feedback)
   *  - Diagnostic skill breakdown at the end to pinpoint weak spots in the epoch.
   */
  import { onMount } from 'svelte';
  import { fly, scale } from 'svelte/transition';
  import { X, Check, ArrowRight, RotateCcw, CircleCheck, CircleX, CircleDot, SkipForward, Award, ScrollText, Eye } from '@lucide/svelte';
  import IconButton from '$lib/design/components/IconButton.svelte';
  import Button from '$lib/design/components/Button.svelte';
  import Badge from '$lib/design/components/Badge.svelte';
  import Card from '$lib/design/components/Card.svelte';
  import ProgressBar from '$lib/design/components/ProgressBar.svelte';
  import ProgressRing from '$lib/design/components/ProgressRing.svelte';
  import Ornament from '$lib/design/components/Ornament.svelte';
  import EmptyState from '$lib/design/components/EmptyState.svelte';
  import QuestionImage from '$lib/components/questions/QuestionImage.svelte';
  import { QUESTION_COMPONENTS } from '$lib/components/questions/registry';
  import { QUESTION_TYPE_LABELS } from '$lib/core/content/schema';
  import { generateQuestions, type GeneratedQuestion } from '$lib/core/content/questions';
  import { kb } from '$lib/core/content/kb.svelte';
  import { db, kvGet } from '$lib/core/db';
  import { logAnswer, skillOf, SKILLS, SKILL_LABELS, type Skill } from '$lib/core/mastery';
  import { record, saveResult } from '$lib/core/progress.svelte';
  import { haptic } from '$lib/core/platform';
  import { burst } from '$lib/design/confetti';
  import { router, navigate } from '$lib/core/router.svelte';
  import { formatDuration, pluralN, WORDS } from '$lib/core/utils/format';
  import { richText } from '$lib/core/utils/text';
  import { toast } from '$lib/core/ui.svelte';
  import { GENRES, type SourceGenre } from './blocks/genres';
  import { blindExcerpt, buildGenreOptions, explainGenreTrap, extractDocumentProjects, type ProjectProgressMap } from './projects';
  import { buildEpochExam, type EpochExamSpec } from './epoch-exam';
  import { markEpochExamSkipped, saveEpochExamPassed } from './epoch-exam-store';

  const periodId = $derived(router.params.period ?? '');
  const period = $derived(kb.periodById.get(periodId));
  const nextPeriod = $derived.by(() => {
    const idx = kb.periods.findIndex((p) => p.id === periodId);
    return idx >= 0 && idx + 1 < kb.periods.length ? kb.periods[idx + 1] : undefined;
  });

  type Stage = 'intro' | 'quiz' | 'doc' | 'done';
  let stage = $state<Stage>('intro');
  let loading = $state(true);
  let exam = $state<EpochExamSpec | null>(null);
  let index = $state(0);
  let revealed = $state(false);
  let scores = $state<number[]>([]);
  let startedAt = $state(Date.now());
  let openReview = $state<number | null>(null);

  // Blind primary-source stage (up to 2 distinct documents)
  let docIndex = $state(0);
  let docGenreOpts = $state<SourceGenre[][]>([]);
  let docPicks = $state<Record<number, SourceGenre>>({});
  let docAnswered = $state<Record<number, boolean>>({});

  onMount(async () => {
    if (!period) {
      loading = false;
      return;
    }
    const [answers, solvedDocs] = await Promise.all([
      db.answers.where('period').equals(period.id).toArray().catch(() => []),
      kvGet<ProjectProgressMap>('projects-done-v1', {}),
    ]);
    const seenEntityIds = new Set(answers.map((a) => a.entity).filter((x): x is string => !!x));
    const solvedDocIds = new Set(Object.keys(solvedDocs));
    // Oversample generously so even after excluding every lesson prompt we still get 18 fresh items.
    const generatedPool = generateQuestions({ periods: [period.id], count: 68 });
    const allDocs = extractDocumentProjects(kb.lessons);

    exam = buildEpochExam({
      periodId: period.id,
      lessons: kb.lessons,
      packQuizzes: kb.quizzes,
      generatedPool,
      seenEntityIds,
      documents: allDocs,
      solvedDocIds,
      count: 18,
      docCount: 2,
    });
    docGenreOpts = exam.documents.map((d) => buildGenreOptions(d.genre));
    loading = false;
  });

  const current = $derived(exam?.questions[index]);
  const currentImage = $derived(current ? kb.questionImage(current) : undefined);
  const QC = $derived(current ? QUESTION_COMPONENTS[current.type] : null);
  const lastScore = $derived(scores[index] ?? 0);
  const verdict = $derived(lastScore >= 0.999 ? 'ok' : lastScore > 0 ? 'part' : 'bad');

  const currentDoc = $derived(exam?.documents[docIndex]);
  const currentDocOpts = $derived(docGenreOpts[docIndex] ?? []);
  const currentDocPick = $derived(docPicks[docIndex] ?? null);
  const currentDocDone = $derived(!!docAnswered[docIndex]);

  const docsAnsweredCount = $derived(
    (exam?.documents ?? []).filter((_, i) => docAnswered[i]).length,
  );
  const docPoints = $derived(
    (exam?.documents ?? []).reduce((sum, d, i) => sum + (docAnswered[i] && docPicks[i] === d.genre ? 1 : 0), 0),
  );
  const totalItems = $derived((exam?.questions.length ?? 0) + docsAnsweredCount);
  const quizCorrect = $derived(scores.filter((s) => s >= 0.999).length);
  const totalCorrect = $derived(quizCorrect + docPoints);
  const totalPoints = $derived(scores.reduce((a, b) => a + b, 0) + docPoints);

  /** Diagnostic breakdown by olympiad skill at the end of the exam. */
  const skillSummary = $derived.by(() => {
    if (!exam) return [];
    const map = new Map<Skill, { ok: number; total: number }>();
    exam.questions.forEach((q, i) => {
      const sk = skillOf(q);
      if (!sk) return;
      const cur = map.get(sk) ?? { ok: 0, total: 0 };
      cur.total++;
      if ((scores[i] ?? 0) >= 0.999) cur.ok++;
      map.set(sk, cur);
    });
    if (docsAnsweredCount > 0) {
      const cur = map.get('sources') ?? { ok: 0, total: 0 };
      cur.total += docsAnsweredCount;
      cur.ok += docPoints;
      map.set('sources', cur);
    }
    return SKILLS.filter((id) => map.has(id)).map((id) => ({
      id,
      title: SKILL_LABELS[id].title,
      ...map.get(id)!,
    }));
  });

  function start() {
    startedAt = Date.now();
    stage = 'quiz';
  }

  function submit(score: number) {
    scores[index] = score;
    revealed = true;
    haptic(score >= 0.999 ? 'success' : score > 0 ? 'tap' : 'error');
    if (current && period) {
      const q = current as GeneratedQuestion;
      logAnswer({ period: period.id, skill: skillOf(q), entity: q.entity, type: q.type, score, src: `exam:${period.id}` });
    }
  }

  async function next() {
    if (!exam) return;
    if (index + 1 < exam.questions.length) {
      index++;
      revealed = false;
      return;
    }
    if (exam.documents.length > 0) {
      docIndex = 0;
      stage = 'doc';
      return;
    }
    await finishExam();
  }

  async function nextDocOrFinish() {
    if (!exam) return;
    if (docIndex + 1 < exam.documents.length) {
      docIndex++;
      return;
    }
    await finishExam();
  }

  async function finishExam() {
    if (!exam || !period) return;
    stage = 'done';
    const n = Math.max(1, totalItems);
    const xp = Math.round(totalPoints * 6) + (totalCorrect === n ? 25 : 0);
    await record({ quizzes: 1, questions: n, xp });
    await saveResult({ kind: 'quiz', ref: `exam:${period.id}`, score: totalCorrect, total: n, ms: Date.now() - startedAt });
    await saveEpochExamPassed(period.id, totalCorrect, n);
    if (totalCorrect / n >= 0.7) setTimeout(() => burst(), 250);
  }

  async function skipExam() {
    if (period) {
      await markEpochExamSkipped(period.id);
      toast(`Зачёт «${period.short}» пропущен — к нему можно вернуться позже`);
    }
    navigate(nextPeriod ? `/course?period=${nextPeriod.id}` : '/course', { replace: true });
  }
</script>

<div class="page immersive run" style:--c={period?.color ?? 'var(--accent)'}>
  <header class="bar">
    <IconButton icon={X} label="Закрыть" onclick={() => router.back('/course')} />
    {#if stage === 'quiz' && exam}
      <div class="grow bar-prog">
        <ProgressBar value={(index + (revealed ? 1 : 0)) / Math.max(1, exam.questions.length)} color={period?.color ?? 'var(--accent)'} height={6} label="Прогресс зачёта" />
      </div>
      <span class="count num">{index + 1}/{exam.questions.length}</span>
    {:else if stage === 'doc' && exam}
      <span class="grow bar-title">Источник {docIndex + 1} из {exam.documents.length}</span>
    {:else}
      <span class="grow bar-title">{period ? `Зачёт · ${period.short}` : 'Рубежный зачёт'}</span>
    {/if}
    {#if stage !== 'done' && stage !== 'intro'}
      <button type="button" class="skip-top" onclick={skipExam}>
        <SkipForward size={14} /> Пропустить
      </button>
    {/if}
  </header>

  {#if loading}
    <div class="center muted">Подбираю свежие вопросы без повторов…</div>
  {:else if !period || !exam || exam.questions.length === 0}
    <EmptyState title="Зачёт пока недоступен" text="Для этой эпохи не хватило новых вопросов без повторения уроков.">
      <Button href="/course">К курсу</Button>
    </EmptyState>
  {:else if stage === 'intro'}
    <div class="intro">
      <Card padding="lg" tone="gold">
        <div class="intro-head">
          <Award size={28} class="acc" />
          <div>
            <span class="eyebrow">Рубежный зачёт эпохи · необязательно</span>
            <h1 class="display">{period.title}</h1>
            <p class="muted small">{period.range}</p>
          </div>
        </div>
        <p class="lead">
          Полноценная проверка по итогам эпохи с диагностикой по навыкам. Все задания подобраны <strong>без повторения</strong> вопросов из пройденных уроков и с приоритетом на ещё не проверенные темы.
        </p>
        <ul class="bullet-list">
          <li><strong>{pluralN(exam.questions.length, WORDS.question)}</strong> разных олимпиадных форматов (даты, деятели, термины, хронология, культура, соотнесение)</li>
          {#if exam.documents.length > 0}
            <li><strong>{pluralN(exam.documents.length, WORDS.source)}</strong> вслепую — определить вид по цели создания (можно пропустить)</li>
          {/if}
          <li>Все {pluralN(exam.excludedPromptsCount, WORDS.question)} из уроков эпохи исключены, чтобы не было повторов</li>
        </ul>
        <div class="intro-acts">
          <Button full size="lg" iconRight={ArrowRight} onclick={start}>Начать зачёт</Button>
          <Button full variant="secondary" icon={SkipForward} onclick={skipExam}>Пропустить и перейти дальше</Button>
        </div>
      </Card>
    </div>
  {:else if stage === 'quiz' && current && QC}
    {#key index}
      <article class="q" in:fly={{ x: 32, duration: 260 }}>
        <div class="row meta">
          <Badge tone="accent">{QUESTION_TYPE_LABELS[current.type]}</Badge>
          <Badge>Без повторов уроков</Badge>
        </div>
        <h2 class="prompt">{current.prompt}</h2>
        {#if currentImage}<QuestionImage src={currentImage} />{/if}
        {#if current.excerpt}<blockquote>{current.excerpt}</blockquote>{/if}
        <QC q={current} {revealed} onsubmit={submit} />

        {#if revealed}
          <div class="feedback {verdict}" in:fly={{ y: 14, duration: 220 }}>
            <span class="v">
              {#if verdict === 'ok'}<Check size={18} /> Верно{:else if verdict === 'part'}Частично верно · {Math.round(lastScore * 100)}%{:else}Неверно{/if}
            </span>
            {#if current.explain}<div class="rich exp">{@html richText(current.explain)}</div>{/if}
            <Button full iconRight={ArrowRight} onclick={next}>
              {index + 1 < exam.questions.length ? 'Далее' : exam.documents.length > 0 ? 'К слепым источникам' : 'Результаты'}
            </Button>
          </div>
        {/if}
      </article>
    {/key}
  {:else if stage === 'doc' && currentDoc}
    {@const doc = currentDoc}
    {@const g = GENRES[doc.genre]}
    {#key doc.id}
      <article class="q" in:fly={{ x: 32, duration: 260 }}>
        <div class="row meta">
          <Badge tone="gold"><ScrollText size={13} /> Слепой источник {docIndex + 1} из {exam.documents.length}</Badge>
        </div>
        <h2 class="prompt">Определите вид этого источника по цели создания</h2>
        <blockquote>{currentDocDone ? doc.excerpt : blindExcerpt(doc.excerpt, doc.years)}</blockquote>

        <div class="g-grid">
          {#each currentDocOpts as opt (opt)}
            {@const picked = currentDocPick === opt}
            {@const right = opt === doc.genre}
            <button
              type="button"
              class="gopt"
              class:ok={currentDocDone && right}
              class:bad={currentDocDone && picked && !right}
              disabled={currentDocDone}
              onclick={() => {
                docPicks = { ...docPicks, [docIndex]: opt };
                docAnswered = { ...docAnswered, [docIndex]: true };
                haptic(right ? 'success' : 'error');
                logAnswer({ period: period.id, skill: 'sources', type: 'single', score: right ? 1 : 0, src: `exam:${period.id}` });
              }}
            >
              <strong>{GENRES[opt].label}</strong>
              <small>{GENRES[opt].purpose}</small>
            </button>
          {/each}
        </div>

        {#if currentDocDone}
          {@const trap = currentDocPick ? explainGenreTrap(currentDocPick, doc.genre) : undefined}
          <div class="feedback {currentDocPick === doc.genre ? 'ok' : 'bad'}" in:fly={{ y: 12, duration: 200 }}>
            <span class="v">{currentDocPick === doc.genre ? 'Верно!' : `Это ${g.label.toLowerCase()}`}</span>
            <p class="exp"><strong>{doc.title}</strong>{#if doc.author || doc.date} ({[doc.author, doc.date].filter(Boolean).join(', ')}){/if}. {#if trap}{trap}{:else}{g.purpose}.{/if}</p>
            <div class="doc-acts">
              <Button full iconRight={ArrowRight} onclick={nextDocOrFinish}>
                {docIndex + 1 < exam.documents.length ? 'Следующий источник' : 'Итоги зачёта'}
              </Button>
              <Button full variant="secondary" icon={Eye} onclick={() => navigate(`/course/projects?id=${encodeURIComponent(doc.id)}`)}>
                Разобрать целиком (50 б.)
              </Button>
            </div>
          </div>
        {:else}
          <Button full variant="ghost" onclick={nextDocOrFinish}>
            {docIndex + 1 < exam.documents.length ? 'Пропустить этот источник' : 'Пропустить источник и перейти к итогам'}
          </Button>
        {/if}
      </article>
    {/key}
  {:else if stage === 'done'}
    {@const n = Math.max(1, totalItems)}
    <div class="results" in:scale={{ start: 0.94, duration: 320 }}>
      <span class="eyebrow">Рубежный зачёт · {period.short}</span>
      <ProgressRing value={totalCorrect / n} size={144} stroke={12} color={totalCorrect / n >= 0.7 ? 'var(--success)' : 'var(--accent)'}>
        <div class="score"><strong class="num">{Math.round((totalPoints / n) * 100)}%</strong><span>{totalCorrect} из {n}</span></div>
      </ProgressRing>
      <h1>{totalCorrect === n ? 'Эпоха пройдена на максимум' : totalCorrect / n >= 0.7 ? 'Уверенный рубеж' : 'Полезная диагностика пробелов'}</h1>
      <Ornament />
      <p class="muted">Время: {formatDuration(Date.now() - startedAt)} · +{Math.round(totalPoints * 6) + (totalCorrect === n ? 25 : 0)} опыта</p>

      {#if skillSummary.length > 0}
        <div class="skills-card surface">
          <span class="eyebrow">Разбор по навыкам</span>
          <div class="sk-grid">
            {#each skillSummary as sk (sk.id)}
              {@const pct = sk.total ? sk.ok / sk.total : 0}
              <div class="sk-row">
                <span class="sk-name">{sk.title}</span>
                <span class="sk-bar"><ProgressBar value={pct} color={pct >= 0.7 ? 'var(--success)' : pct >= 0.4 ? 'var(--warning)' : 'var(--danger)'} height={5} /></span>
                <span class="sk-num num">{sk.ok}/{sk.total}</span>
              </div>
            {/each}
          </div>
        </div>
      {/if}

      <div class="review stack">
        {#each exam.questions as q, i (i)}
          {@const s = scores[i]}
          <button type="button" class="rv surface" onclick={() => (openReview = openReview === i ? null : i)}>
            <span class="ico">{#if s === undefined}<CircleDot size={18} />{:else if s >= 0.999}<CircleCheck size={18} />{:else if s > 0}<CircleDot size={18} />{:else}<CircleX size={18} />{/if}</span>
            <span class="grow txt"><small>{QUESTION_TYPE_LABELS[q.type]}</small>{q.prompt}</span>
          </button>
          {#if openReview === i && q.explain}<div class="explain rich" transition:fly={{ y: -6, duration: 160 }}>{@html richText(q.explain)}</div>{/if}
        {/each}
      </div>

      <div class="stack actions">
        {#if nextPeriod}
          <Button full iconRight={ArrowRight} onclick={() => navigate(`/course?period=${nextPeriod.id}`, { replace: true })}>
            Следующая эпоха: {nextPeriod.short}
          </Button>
        {/if}
        <Button full variant="secondary" icon={RotateCcw} onclick={() => location.reload()}>Новый вариант зачёта</Button>
        <Button full variant="ghost" onclick={() => navigate('/course', { replace: true })}>Вернуться к курсу</Button>
      </div>
    </div>
  {/if}
</div>

<style>
  .run { display: flex; flex-direction: column; min-height: 100dvh; }
  .bar { display: flex; align-items: center; gap: var(--sp-2); padding: calc(var(--safe-top) + var(--sp-3)) 0 var(--sp-3); position: sticky; top: 0; background: var(--bg); z-index: 5; }
  .bar-title { font-weight: 700; font-size: var(--text-sm); color: var(--ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .bar-prog { min-width: 0; }
  .skip-top { display: inline-flex; align-items: center; gap: 5px; padding: 6px 10px; border-radius: var(--r-md); border: 1px solid var(--line); background: var(--surface); color: var(--ink-2); font: inherit; font-size: var(--text-xs); font-weight: 650; cursor: pointer; white-space: nowrap; flex: none; }
  .count { font-weight: 700; color: var(--ink-3); font-size: var(--text-xs); flex: none; }
  .center { flex: 1; display: grid; place-items: center; }

  .intro { padding-top: var(--sp-2); }
  .intro-head { display: flex; align-items: flex-start; gap: var(--sp-3); margin-bottom: var(--sp-3); }
  .intro-head h1 { font-size: var(--text-2xl); line-height: 1.15; margin: 2px 0; }
  .intro-head :global(.acc) { color: var(--c); flex: none; margin-top: 4px; }
  .lead { font-family: var(--font-read); font-size: var(--text-md); line-height: 1.55; margin: 0 0 var(--sp-3); }
  .bullet-list { margin: 0 0 var(--sp-4); padding-left: 1.2em; display: flex; flex-direction: column; gap: 6px; font-size: var(--text-sm); color: var(--ink-2); line-height: 1.45; }
  .intro-acts { display: flex; flex-direction: column; gap: var(--sp-2); }

  .q { display: flex; flex-direction: column; gap: var(--sp-3); padding-top: var(--sp-2); padding-bottom: var(--sp-6); }
  .meta { gap: var(--sp-2); flex-wrap: wrap; }
  .prompt { font-size: var(--text-2xl); line-height: 1.2; margin: 0; }
  blockquote { white-space: pre-line; margin: 0; padding: var(--sp-4); border: 1px solid color-mix(in srgb, var(--gold) 35%, var(--line)); background: var(--gold-soft); border-radius: var(--r-md); font-family: var(--font-read); font-size: var(--text-md); line-height: 1.55; }
  .g-grid { display: grid; grid-template-columns: 1fr; gap: 8px; }
  @media (min-width: 560px) { .g-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  .gopt { display: flex; flex-direction: column; gap: 2px; padding: 10px 12px; border-radius: var(--r-md); border: 1px solid var(--line); background: var(--surface); color: var(--ink); text-align: left; font: inherit; cursor: pointer; }
  .gopt strong { font-size: var(--text-sm); }
  .gopt small { font-size: var(--text-xs); color: var(--ink-2); }
  .gopt.ok { border-color: var(--success); background: color-mix(in srgb, var(--success) 13%, var(--surface)); }
  .gopt.bad { border-color: var(--danger); background: color-mix(in srgb, var(--danger) 11%, var(--surface)); }
  .doc-acts { display: flex; flex-direction: column; gap: var(--sp-2); }

  .feedback { display: flex; flex-direction: column; gap: var(--sp-3); padding: var(--sp-4); border-radius: var(--r-lg); border: 1px solid var(--line); background: var(--surface); box-shadow: var(--shadow-2); }
  .feedback .v { display: inline-flex; align-items: center; gap: 6px; font-weight: 700; }
  .feedback.ok .v { color: var(--success); }
  .feedback.part .v { color: var(--warning); }
  .feedback.bad .v { color: var(--danger); }
  .exp { font-size: var(--text-sm); color: var(--ink-2); line-height: 1.5; margin: 0; }

  .results { display: flex; flex-direction: column; align-items: center; gap: var(--sp-3); text-align: center; padding: var(--sp-4) 0 var(--sp-6); }
  .results h1 { font-size: var(--text-2xl); margin: 0; }
  .score { display: flex; flex-direction: column; }
  .score strong { font-family: var(--font-display); font-size: var(--text-3xl); }
  .score span { font-size: var(--text-xs); color: var(--ink-3); }

  .skills-card {
    width: 100%;
    padding: var(--sp-3) var(--sp-4);
    border-radius: var(--r-lg);
    text-align: left;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .sk-grid { display: flex; flex-direction: column; gap: 7px; }
  .sk-row { display: grid; grid-template-columns: 110px 1fr 40px; align-items: center; gap: 10px; font-size: var(--text-xs); }
  .sk-name { color: var(--ink-2); font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .sk-num { text-align: right; font-weight: 700; color: var(--ink); }

  .review { width: 100%; --gap: var(--sp-2); text-align: left; margin-top: var(--sp-2); }
  .rv { display: flex; gap: var(--sp-3); align-items: flex-start; padding: var(--sp-3); border-radius: var(--r-md); cursor: pointer; text-align: left; width: 100%; border: 0; color: var(--ink); font: inherit; }
  .rv .ico { color: var(--ink-3); display: grid; margin-top: 2px; }
  .txt { font-size: var(--text-sm); line-height: 1.35; display: flex; flex-direction: column; }
  .txt small { font-size: var(--text-2xs); color: var(--ink-3); text-transform: uppercase; letter-spacing: 0.06em; font-weight: 650; }
  .explain { padding: var(--sp-3) var(--sp-4); background: var(--surface-2); border-radius: var(--r-md); font-size: var(--text-sm); color: var(--ink-2); }
  .actions { width: 100%; margin-top: var(--sp-3); --gap: var(--sp-2); }
</style>
