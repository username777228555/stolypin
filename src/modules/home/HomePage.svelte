<script lang="ts">
  import { onMount } from 'svelte';
  import { Search, Flame, Layers, Swords, UserSearch, Crosshair, ChartGantt, Network, Sparkles, BookOpen, ArrowRight, CalendarDays, Crown, CalendarCheck, Download, X, RotateCcw, Target, Feather, Compass, Flag, Award, ScrollText } from '@lucide/svelte';
  import Emblem from '$lib/design/components/Emblem.svelte';
  import WinterHeroArt from '$lib/design/components/WinterHeroArt.svelte';
  import IconButton from '$lib/design/components/IconButton.svelte';
  import ProgressRing from '$lib/design/components/ProgressRing.svelte';
  import Button from '$lib/design/components/Button.svelte';
  import Card from '$lib/design/components/Card.svelte';
  import Tile from '$lib/design/components/Tile.svelte';
  import Ornament from '$lib/design/components/Ornament.svelte';
  import Painting from '$lib/design/components/Painting.svelte';
  import { reveal, dailyPick } from '$lib/design/motion';
  import PeriodCard from '$lib/components/PeriodCard.svelte';
  import EntityRow from '$lib/components/EntityRow.svelte';
  import VasilyCard from './VasilyCard.svelte';
  import ImageCredit from '$lib/components/ImageCredit.svelte';
  import { kb } from '$lib/core/content/kb.svelte';
  import { progress, currentRank } from '$lib/core/progress.svelte';
  import { settings, motionOK, activeWinter } from '$lib/core/settings.svelte';
  import { daysUntilNewYear } from '$lib/core/season';
  import { buildQueue } from '$lib/core/srs';
  import { db, type BookMeta } from '$lib/core/db';
  import { greeting, formatDateLong, pluralN, WORDS, monthGen, formatEventDate, formatSpan } from '$lib/core/utils/format';
  import { hashString, mulberry32, pick } from '$lib/core/utils/random';
  import { navigate } from '$lib/core/router.svelte';
  import { update, dismissUpdate } from '$lib/core/update.svelte';
  import { openSheet } from '$lib/core/ui.svelte';
  import { mistakesStats } from '$lib/modules/quiz/mistakes';
  import { duePlan, type LessonState } from '$lib/modules/course/progress';
  import { epochExamState } from '$lib/modules/course/epoch-exam-store';
  import type { EpochExamMap } from '$lib/modules/course/epoch-exam';
  import { computeOlympiadPlan } from '$lib/modules/course/olymp-plan';
  import { pickStudyFocus } from '$lib/modules/course/study-focus';
  import OlympiadGoalSheet from '$lib/modules/course/OlympiadGoalSheet.svelte';
  import type { LessonItem } from '$lib/core/content/schema';
  import { masteryMap, weakest, SKILL_LABELS, type Skill, type Cell } from '$lib/core/mastery';

  let due = $state(0);
  let fresh = $state(0);
  let lastBook = $state<BookMeta | null>(null);
  // «План на сегодня»: what actually moves results — due mistakes, the weakest cell of the knowledge map, an extended answer.
  let mist = $state({ due: 0, total: 0, checks: 0 });
  let weak = $state<{ period: string; skill: Skill; cell?: Cell } | null>(null);
  // Learning before testing: lesson reviews due today and the next lesson of the course.
  let lessonsDue = $state<LessonItem[]>([]);
  let nextLesson = $state<LessonItem | undefined>();
  let planReady = $state(false);
  let courseProg = $state<Record<string, LessonState>>({});
  let epochExams = $state<EpochExamMap>({});

  onMount(async () => {
    const [plan, ex, q] = await Promise.all([
      duePlan(), epochExamState(), buildQueue({ newLimit: settings.newPerDay }),
    ]);
    due = q.due.length;
    fresh = q.fresh.length;
    lessonsDue = plan.due;
    nextLesson = plan.next;
    courseProg = plan.state;
    epochExams = ex;
    planReady = true;
    lastBook = (await db.books.orderBy('openedAt').reverse().first()) ?? null;
    mist = await mistakesStats();
    weak = weakest(await masteryMap(), kb.periods.map((p) => p.id));
  });

  const olymp = $derived(
    computeOlympiadPlan({
      goal: settings.olympiad,
      periods: kb.periods,
      lessons: kb.lessons,
      state: courseProg,
      exams: epochExams,
    }),
  );

  function openGoalSheet() {
    openSheet({ component: OlympiadGoalSheet, title: 'Маршрут до олимпиады' });
  }

  const now = new Date();
  // «Картина дня»: one of the event illustrations, the same all day. Hero backdrop: a period cover painting.
  const artOfDay = $derived.by(() => {
    void kb.version;
    // Every other day a work of art, otherwise an illustrated event (both from content packs).
    const art = kb.culture.flatMap((c) => {
      const ent = kb.get(c.id);
      const src = c.image && ent ? kb.imageOf(ent) : undefined;
      return src && (c.kind === 'painting' || c.kind === 'icon') ? [{ id: c.id, title: c.title, sub: formatSpan(c.year, c.endYear, c.circa), period: c.period, info: c.imageInfo, src }] : [];
    });
    const events = kb.events.flatMap((e) => {
      const ent = kb.get(e.id);
      const src = e.image && ent ? kb.imageOf(ent) : undefined;
      return src && (e.importance ?? 2) >= 2 ? [{ id: e.id, title: e.title, sub: formatEventDate(e), period: e.period, info: e.imageInfo, src }] : [];
    });
    return dailyPick(now.getDate() % 2 && art.length ? art : events.length ? events : art, 'art');
  });

  const nextStarted = $derived(nextLesson && courseProg[nextLesson.id]?.at !== undefined);
  const nextNote = $derived(nextLesson ? [
    kb.periodById.get(nextLesson.period)?.short,
    nextLesson.minutes ? `${nextLesson.minutes}\u00a0мин чтения и\u00a0вопросы` : '',
  ].filter(Boolean) : []);
  const cards = $derived(due + fresh);
  const cardsHref = $derived(cards ? '/cards/session' : '/cards');
  const cardsLabel = $derived(cards ? `Повторить ${pluralN(cards, ['карточку', 'карточки', 'карточек'])}` : 'Выбрать колоду');

  // Выносим первый шаг плана на обложку, не меняя очерёдность или режим перед туром.
  const focus = $derived.by(() => {
    const step = pickStudyFocus({
      reviews: lessonsDue, epoch: olymp.activeEpoch, next: nextLesson, phase: olymp.phase, state: courseProg,
    });
    if (step?.kind === 'exam') {
      return {
        kind: 'exam', icon: Award, label: 'Рубежный зачёт', title: step.epoch.short,
        note: 'Все основные уроки эпохи пройдены', action: 'К зачёту',
        href: `/course/exam/${step.epoch.periodId}`, period: step.epoch.periodId,
      };
    }
    if (step?.kind === 'review' || step?.kind === 'lesson') {
      const review = step.kind === 'review';
      const started = !review && step.opened !== undefined;
      return {
        kind: step.kind, icon: BookOpen,
        label: review ? 'На повторение' : started ? 'Урок начат' : 'Новый урок',
        title: step.lesson.title, period: step.lesson.period, href: `/lesson/${step.lesson.id}`,
        note: review
          ? `Вспомните урок и проверьте себя${step.more > 0 ? ` · Ещё ${pluralN(step.more, WORDS.lesson)}` : ''}`
          : nextNote.join('\n'),
        action: review ? 'Повторить урок' : started ? 'Продолжить' : 'Начать урок',
      };
    }
    // Перед туром и после курса не предлагаем новый урок: оставляем быстрый вход в карточки.
    return {
      kind: 'cards', icon: Layers, label: 'Практика', title: 'Карточки',
      note: 'Интервальное повторение', action: cardsLabel, href: cardsHref, period: undefined,
    };
  });
  const heroCover = $derived.by(() => {
    const period = focus.period && kb.periodById.get(focus.period);
    return (period && kb.periodCover(period)) || dailyPick(kb.periods.map((p) => kb.periodCover(p)).filter((x): x is string => !!x), 'hero');
  });
  const winter = $derived(activeWinter());
  const toNy = daysUntilNewYear();
  const goal = $derived(progress.today.xp / Math.max(1, settings.dailyGoal));
  const onThisDay = $derived.by(() => {
    void kb.version;
    const m = now.getMonth() + 1;
    const d = now.getDate();
    const exact = kb.events.filter((e) => e.month === m && e.day === d);
    if (exact.length) return { title: `${d} ${monthGen(m)} в истории`, items: exact.slice(0, 3) };
    const month = kb.events.filter((e) => e.month === m);
    const rng = mulberry32(hashString(now.toDateString()));
    if (month.length) return { title: `Было в ${['январе', 'феврале', 'марте', 'апреле', 'мае', 'июне', 'июле', 'августе', 'сентябре', 'октябре', 'ноябре', 'декабре'][m - 1]}`, items: [pick(month, rng)] };
    return kb.events.length ? { title: 'Событие дня', items: [pick(kb.events, rng)] } : null;
  });
</script>

<div class="page">
  <header class="top">
    <div class="brand">
      <Emblem size={40} />
      <div>
        <strong class="display">СТОЛЫПИНЪ</strong>
      </div>
    </div>
    <IconButton icon={Search} label="Поиск" variant="surface" onclick={() => navigate('/search')} />
  </header>

  <section class="greet">
    <h1>{greeting()}{settings.name ? `, ${settings.name}` : ''}</h1>
    <div class="greet-meta">
      <p class="muted">{formatDateLong(now)}</p>
      {#if winter !== 'off' && toNy !== null}
        <span class="ny-pill">
          <Sparkles size={12} />
          {toNy === 0 ? 'С Новым годом!' : `До Нового года ${pluralN(toNy, WORDS.day)}`}
        </span>
      {/if}
    </div>
  </section>

  {#if update.available}
    <div class="update" role="status">
      <Download size={20} />
      <a class="grow" href={update.available.url} target="_blank" rel="noreferrer">
        <strong>Вышла версия {update.available.version}</strong>
        <small>Нажмите, чтобы скачать и обновить</small>
      </a>
      <IconButton icon={X} label="Позже" onclick={dismissUpdate} />
    </div>
  {/if}

  <section class="hero" class:long={focus.title.length > 50} aria-busy={!planReady} aria-label="С чего начать">
    {#if winter !== 'off'}
      <div class="season-art"><WinterHeroArt {winter} /></div>
    {:else if heroCover}
      <img class="hero-art" class:drift={motionOK()} src={heroCover} alt="" aria-hidden="true" />
      <div class="hero-bg" aria-hidden="true"></div>
    {/if}
    {#if planReady}
      <div class="hero-info">
        <span class="eyebrow light"><focus.icon size={16} aria-hidden="true" />{focus.label}</span>
        <h2>{focus.title}</h2>
        <p>{focus.note}</p>
      </div>
      <div class="hero-actions">
        <Button variant="gold" iconRight={ArrowRight} href={focus.href}>{focus.action}</Button>
      </div>
    {:else}
      <span class="eyebrow light">План на сегодня</span>
    {/if}
  </section>

  <div class="day-summary">
    <ProgressRing value={goal} size={60} stroke={5} track="var(--line-strong)">
      <div class="ring-txt">
        <span class="sr-only">Цель дня: </span>
        <strong class="num">{progress.today.xp}</strong>
        <span>из {settings.dailyGoal}</span>
        <span class="sr-only"> очков опыта</span>
      </div>
    </ProgressRing>
    <div class="day-info">
      <strong class="rank"><span class="sr-only">Чин: </span>{currentRank().title}</strong>
      <span class="streak"><Flame size={15} />{pluralN(progress.streak, WORDS.day)} подряд</span>
    </div>
    {#if planReady && focus.kind !== 'cards'}
      <Button class="cards-shortcut" variant="secondary" icon={Layers} href={cardsHref} label={cards ? cardsLabel : 'Выбрать колоду карточек'}>
        {cards ? pluralN(cards, WORDS.card) : 'Карточки'}
      </Button>
    {/if}
  </div>

  <VasilyCard due={cards} />

  <section class="section plan">
    <div class="section-title">
      <h2>План на сегодня</h2>
      <a href="#/quiz/map" class="more">Карта знаний <ArrowRight size={14} /></a>
    </div>
    {#if olymp.track}
      <button type="button" class="route-strip surface" class:sprint={olymp.phase === 'sprint'} onclick={openGoalSheet}>
        <span class="rs-ico" aria-hidden="true"><Flag size={16} /></span>
        <span class="grow rs-body">
          <span class="rs-top">
            <strong>Маршрут: {olymp.track.short}</strong>
            {#if olymp.daysLeft !== null && olymp.daysLeft >= 0}
              <span class="rs-days num">{olymp.daysLeft === 0 ? 'Сегодня тур' : `до тура ${pluralN(olymp.daysLeft, WORDS.day)}`}</span>
            {/if}
          </span>
          <small>{olymp.rhythmLine}</small>
        </span>
        <span class="rs-edit">Изм.</span>
      </button>
    {/if}
    <div class="stack plan-list">
      {#if focus.kind !== 'exam' && olymp.activeEpoch?.examStatus === 'ready'}
        <Card href="/course/exam/{olymp.activeEpoch.periodId}" padding="sm" tone="gold">
          <div class="row pl"><Award size={20} /><span class="grow"><strong>Рубежный зачёт: {olymp.activeEpoch.short}</strong><small>Все основные уроки эпохи пройдены — проверьте себя перед переходом дальше</small></span><ArrowRight size={16} /></div>
        </Card>
      {/if}
      {#if focus.kind !== 'lesson' && nextLesson && olymp.phase !== 'sprint'}
        <Card href="/lesson/{nextLesson.id}" padding="sm">
          <div class="row pl"><BookOpen size={20} /><span class="grow"><strong>{nextStarted ? 'Дочитать урок' : 'Новый урок'}: {nextLesson.title}</strong><small>{nextNote.join(' · ')}</small></span><ArrowRight size={16} /></div>
        </Card>
      {/if}
      {#if mist.due}
        <Card href="/quiz/run?src=mistakes" padding="sm">
          <div class="row pl"><RotateCcw size={20} /><span class="grow"><strong>Повторение по расписанию</strong><small>{mist.checks ? 'ошибки и проверки недельной давности — запомнилось ли?' : 'ошибки вернулись — проверьте, запомнилось ли'}</small></span><span class="num cnt">{mist.due}</span></div>
        </Card>
      {/if}
      {#if olymp.phase === 'sprint'}
        <Card href="/maps?mode=blind" padding="sm">
          <div class="row pl"><Compass size={20} /><span class="grow"><strong>Слепые карты перед туром</strong><small>Быстрая тренировка ключевых точек и походов без перегрузки</small></span><ArrowRight size={16} /></div>
        </Card>
        <Card href="/course/projects" padding="sm">
          <div class="row pl"><ScrollText size={20} /><span class="grow"><strong>Исторический проект (50 б.)</strong><small>Освежить алгоритм разбора слепого источника</small></span><ArrowRight size={16} /></div>
        </Card>
      {:else if weak}
        <Card href="/quiz/run?src=gen&count=10&periods={weak.period}&skills={weak.skill}" padding="sm">
          <div class="row pl"><Target size={20} /><span class="grow"><strong>Слабое место: {SKILL_LABELS[weak.skill].title.toLowerCase()}</strong><small>{kb.periodById.get(weak.period)?.short} · {weak.cell?.score != null ? `${Math.round(weak.cell.score * 100)}% верных` : 'ещё не проверяли'}</small></span><ArrowRight size={16} /></div>
        </Card>
      {:else}
        <Card href="/quiz/run?src=gen&count=20" padding="sm">
          <div class="row pl"><Target size={20} /><span class="grow"><strong>Проверка по всем эпохам</strong><small>20 вопросов — карта знаний покажет, с чего начать</small></span><ArrowRight size={16} /></div>
        </Card>
      {/if}
      {#if olymp.phase !== 'sprint'}
        <Card href="/quiz/run?src=type&t=open&count=2" padding="sm">
          <div class="row pl"><Feather size={20} /><span class="grow"><strong>Развёрнутый ответ</strong><small>2 задания: причины, последствия, деятельность — как на олимпиаде</small></span><ArrowRight size={16} /></div>
        </Card>
      {/if}
    </div>
    {#if kb.lessons.length}
      <div class="plan-foot">
        {#if !olymp.track}
          <button type="button" class="route-set" onclick={openGoalSheet}>
            <Flag size={13} /> Настроить маршрут до олимпиады
          </button>
        {/if}
        <a href="#/course" class="more">Весь курс · {pluralN(kb.lessons.length, WORDS.lesson)} <ArrowRight size={14} /></a>
      </div>
    {/if}
  </section>

  {#if lastBook}
    <Card href="/read/{lastBook.id}" class="continue">
      <div class="row">
        <span class="book-ico"><BookOpen size={20} /></span>
        <div class="grow">
          <span class="eyebrow">Продолжить чтение</span>
          <strong class="clamp-2">{lastBook.title}</strong>
        </div>
        <span class="pct num">{Math.round((lastBook.progress ?? 0) * 100)}%</span>
      </div>
    </Card>
  {/if}

  {#if artOfDay}
    <section class="section" use:reveal>
      <div class="section-title">
        <h2>Картина дня</h2>
        <a href="#/gallery" class="more">Галерея <ArrowRight size={14} /></a>
      </div>
      <Painting src={artOfDay.src} alt={artOfDay.title} height="210px" onclick={() => navigate(`/gallery?open=${artOfDay.id}`)}>
        {#snippet caption()}
          <b class="art-t">{artOfDay.title}</b>
          <small class="art-d">{artOfDay.sub} · {kb.periodById.get(artOfDay.period)?.short}</small>
        {/snippet}
      </Painting>
      <div class="art-credit"><ImageCredit info={artOfDay.info} compact shown={[artOfDay.title]} /></div>
    </section>
  {/if}

  <section class="section">
    <div class="section-title">
      <h2>Эпохи</h2>
      <a href="#/explore" class="more">Все <ArrowRight size={14} /></a>
    </div>
    <div class="hscroll">
      {#each kb.periods as p, i (p.id)}
        <PeriodCard period={p} index={i} />
      {/each}
    </div>
  </section>

  <section class="section" use:reveal>
    <div class="section-title"><h2>Практика</h2></div>
    <div class="grid-2 wide-3">
      <Tile icon={Layers} title="Карточки" description="Интервальные повторения" href="/cards" tint="#7c1d2b" badge={due || null} />
      <Tile icon={Sparkles} title="Тест дня" description="10 вопросов по всем эпохам" href="/quiz/run?src=daily" tint="#a87a28" />
      <Tile icon={Swords} title="Хронология" description="Выложи события по порядку" href="/games/chronology" tint="#2b4f8c" />
      <Tile icon={UserSearch} title="Кто я?" description="Угадай по подсказкам" href="/games/whoami" tint="#1d6b57" />
      <Tile icon={Crosshair} title="Год-снайпер" description="Попади в дату" href="/games/sniper" tint="#a3202e" />
      <Tile icon={ChartGantt} title="Лента времени" description="Синхронная хронология" href="/timeline" tint="#56627a" />
      <Tile icon={Crown} title="При ком это было?" description="Событие → правитель" href="/games/reign" tint="#a87a28" />
      <Tile icon={CalendarCheck} title="Ключевые даты" description="Шпаргалка с самопроверкой" href="/dates" tint="#8e2430" />
      <Tile icon={Compass} title="Слепые карты" description="58 карт: походы и битвы" href="/maps?mode=blind" tint="#2b4c7e" />
    </div>
  </section>

  {#if onThisDay}
    <section class="section">
      <div class="section-title">
        <h2 class="row"><CalendarDays size={20} /> {onThisDay.title}</h2>
      </div>
      <Card padding="sm">
        {#each onThisDay.items as e (e.id)}
          <EntityRow entity={{ kind: 'event', item: e, pack: kb.get(e.id)?.pack ?? '' }} />
        {/each}
      </Card>
    </section>
  {/if}

  <section class="section explore-more">
    <Card href="/graph" padding="lg" tone="sunken">
      <div class="row">
        <Network size={28} class="accent-ico" />
        <div class="grow">
          <strong>Граф связей</strong>
          <p class="muted">Кто кому наследовал, что к чему привело — вся история одной сетью.</p>
        </div>
        <ArrowRight size={18} />
      </div>
    </Card>
    <Ornament variant="flourish" width={220} />
    <p class="foot muted">
      {pluralN(kb.events.length, WORDS.event)} · {pluralN(kb.persons.length, WORDS.person)} · {pluralN(kb.culture.length, WORDS.monument)} · {pluralN(kb.terms.length, WORDS.term)}
    </p>
  </section>
</div>

<style>
  .plan-list { --gap: var(--sp-2); }
  .plan-foot { display: flex; align-items: center; justify-content: space-between; gap: var(--sp-2); flex-wrap: wrap; margin-top: var(--sp-2); }
  .plan-foot .more { margin-left: auto; }
  .route-strip {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 10px 12px;
    margin-bottom: var(--sp-2);
    border-radius: var(--r-md);
    border: 1px solid color-mix(in srgb, var(--gold) 38%, var(--line));
    background: var(--gold-soft);
    color: var(--ink);
    text-align: left;
    cursor: pointer;
  }
  .route-strip.sprint {
    background: color-mix(in srgb, var(--accent-soft) 65%, var(--surface));
    border-color: color-mix(in srgb, var(--accent) 42%, var(--line));
  }
  .rs-ico {
    width: 30px;
    height: 30px;
    flex: none;
    border-radius: 9px;
    display: grid;
    place-items: center;
    background: color-mix(in srgb, var(--accent) 14%, var(--surface));
    color: var(--accent);
  }
  .rs-body { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .rs-top { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
  .rs-top strong { font-size: var(--text-sm); line-height: 1.25; }
  .rs-days { font-size: var(--text-2xs); font-weight: 700; color: var(--accent); }
  .rs-body small { font-size: var(--text-xs); color: var(--ink-2); line-height: 1.3; }
  .rs-edit { font-size: var(--text-2xs); font-weight: 650; color: var(--accent); flex: none; }
  .route-set {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 10px;
    border-radius: var(--r-full);
    border: 1px solid var(--line);
    background: var(--surface);
    color: var(--ink-2);
    font-size: var(--text-xs);
    font-weight: 600;
    cursor: pointer;
  }
  .route-set :global(svg) { color: var(--accent); }
  .pl { gap: var(--sp-3); color: var(--accent); }
  .pl .grow { display: flex; flex-direction: column; color: var(--ink); }
  .pl small { color: var(--ink-3); font-size: var(--text-xs); line-height: 1.3; }
  .pl .cnt { font-family: var(--font-display); font-size: var(--text-xl); font-weight: 700; color: var(--danger); }
  .update { display: flex; align-items: center; gap: var(--sp-3); padding: var(--sp-3) var(--sp-3) var(--sp-3) var(--sp-4); margin-bottom: var(--sp-3); border-radius: var(--r-lg); background: var(--success-soft); color: var(--success); border: 1px solid color-mix(in srgb, var(--success) 35%, transparent); }
  .update a { display: flex; flex-direction: column; color: var(--ink); text-decoration: none; }
  .update small { color: var(--ink-3); font-size: var(--text-xs); }
  .top { display: flex; align-items: center; justify-content: space-between; padding: calc(var(--safe-top) + var(--sp-4) + var(--winter-top-pad, 0px)) 0 var(--sp-2); }
  .brand { display: flex; align-items: center; gap: var(--sp-3); }
  .brand strong { display: block; font-size: var(--text-lg); letter-spacing: 0.14em; line-height: 1.1; }
  .greet { margin: var(--sp-2) 0 var(--sp-4); }
  .greet h1 { font-size: clamp(var(--text-xl), 8vw, var(--text-3xl)); overflow-wrap: anywhere; }
  .greet-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; margin-top: 2px; }
  .greet p::first-letter { text-transform: uppercase; }
  .ny-pill {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 3px 10px;
    border-radius: var(--r-full);
    font-size: var(--text-2xs);
    font-weight: 650;
    letter-spacing: 0.01em;
    background: var(--surface);
    color: var(--winter-orn-1, var(--accent));
    border: 1px solid color-mix(in srgb, var(--winter-orn-1, var(--accent)) 32%, var(--line));
    box-shadow: var(--shadow-1);
  }
  .hero {
    position: relative;
    overflow: hidden;
    border-radius: var(--r-xl);
    padding: var(--sp-6);
    min-height: 214px;
    color: #fff8ea;
    --hero-shade: #3f0c15;
    background: linear-gradient(150deg, #8f2233 0%, #6a1623 55%, var(--hero-shade));
    box-shadow: var(--shadow-2);
  }
  .hero-art {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    /* Keep this separate layer: Android can animate the slow drift without repainting. */
    opacity: 0.85;
    transform: scale(1.08);
    pointer-events: none;
  }
  .hero-art.drift { will-change: transform; animation: hero-drift 26s ease-in-out infinite alternate; }
  @keyframes hero-drift { to { transform: scale(1.2) translate(-3%, 2%); } }
  .art-t { font-family: var(--font-display); font-size: var(--text-lg); line-height: 1.2; }
  .art-d { font-size: var(--text-xs); opacity: 0.85; }
  .art-credit { margin-top: var(--sp-2); padding: 0 4px; }
  .hero-bg {
    position: absolute;
    inset: 0;
    background: linear-gradient(95deg, var(--hero-shade), color-mix(in srgb, var(--hero-shade) 85%, transparent) 45%,
      color-mix(in srgb, var(--hero-shade) 62%, transparent) 70%, transparent);
    pointer-events: none;
  }
  .hero::after {
    content: '';
    position: absolute;
    inset: 8px;
    border: 1px solid rgba(240, 207, 130, 0.35);
    border-radius: calc(var(--r-xl) - 8px);
    pointer-events: none;
  }
  /* Гжель: зимнее сумеречное небо, фарфоровый блеск и серебристо-золотая кайма */
  :global([data-winter='gzhel']) .hero {
    background: linear-gradient(148deg, #1d53c2 0%, #13398c 54%, #0a2058 100%);
    border: 1px solid rgba(164, 206, 255, 0.36);
    box-shadow: 0 14px 32px -6px rgba(13, 38, 94, 0.36), inset 0 1px 0 rgba(214, 236, 255, 0.28);
  }
  :global([data-theme='dark'][data-winter='gzhel']) .hero {
    background: linear-gradient(148deg, #16409c 0%, #0e2a6b 55%, #07173f 100%);
    border-color: rgba(138, 190, 255, 0.34);
    box-shadow: 0 16px 36px -6px rgba(0, 0, 0, 0.56), inset 0 1px 0 rgba(186, 220, 255, 0.24);
  }
  :global([data-winter='gzhel']) .hero::after {
    border: 1px solid rgba(214, 234, 255, 0.44);
  }
  :global([data-winter='gzhel']) .hero-actions :global(.btn.gold) {
    background: linear-gradient(180deg, #ffffff 0%, #e4effd 100%);
    color: #10327c;
    border-color: rgba(255, 255, 255, 0.78);
    box-shadow: 0 6px 18px rgba(7, 22, 58, 0.32), inset 0 1px 0 #ffffff;
  }
  :global([data-winter='gzhel']) .hero-actions :global(.btn.gold svg) {
    color: #c49228;
  }
  /* Хохлома: глубокий чёрный лак с тёплым отблеском, двойная золотая рама и сусальная кнопка */
  :global([data-winter='khokhloma']) .hero {
    background:
      radial-gradient(circle at 86% 42%, rgba(208, 42, 28, 0.2), transparent 52%),
      linear-gradient(148deg, #21150a 0%, #110b06 55%, #070402 100%);
    border: 1px solid rgba(236, 184, 61, 0.42);
    box-shadow: 0 16px 36px -6px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(250, 218, 128, 0.24);
  }
  :global([data-winter='khokhloma']) .hero::after {
    border: 1.25px solid rgba(236, 184, 61, 0.88);
    box-shadow: inset 0 0 0 2.5px rgba(217, 45, 32, 0.34);
  }
  :global([data-winter='khokhloma']) .hero-actions :global(.btn.gold) {
    background: linear-gradient(180deg, #fae08c 0%, #dda12c 62%, #b57714 100%);
    color: #1f1103;
    border-color: rgba(253, 232, 160, 0.65);
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 248, 214, 0.65);
  }
  /* Anchor the illustration at the right edge, even when a long title makes the hero taller. */
  .season-art {
    position: absolute;
    inset: auto 0 0 auto;
    width: min(100%, 360px);
    aspect-ratio: 360 / 216;
    mask-image: linear-gradient(to right, transparent 56%, currentColor 78%);
    pointer-events: none;
  }
  .hero-info {
    position: relative;
    display: grid;
    gap: var(--sp-2);
    width: 74%;
    overflow-wrap: anywhere;
    text-shadow: 0 1px 5px rgba(0, 0, 0, .35);
  }
  .eyebrow.light {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: var(--sp-2);
    color: inherit;
  }
  .hero-info h2 {
    font-size: clamp(var(--text-xl), 6.15vw, var(--text-2xl));
    line-height: 1.08;
    text-wrap: balance;
  }
  .hero-info p { font-size: var(--text-sm); line-height: 1.4; text-wrap: balance; white-space: pre-line; }
  /* Long lesson names stay fully readable. Move the artwork below the title, beside the caption. */
  .hero.long .hero-info { width: 100%; }
  .hero.long h2 { font-size: var(--text-lg); line-height: 1.18; text-wrap: pretty; }
  .hero.long p { width: 74%; }
  .hero.long .season-art { width: min(100%, 228px); }
  .hero.long .hero-bg {
    background: linear-gradient(140deg, var(--hero-shade), color-mix(in srgb, var(--hero-shade) 75%, transparent) 72%, transparent);
  }
  .hero-actions { position: relative; margin-top: var(--sp-3); }
  .hero-actions :global(.btn) {
    max-width: 100%;
    white-space: normal;
    height: auto;
    min-height: var(--h);
    padding-block: var(--sp-2);
  }
  .hero-actions :global(.btn:focus-visible) { outline-color: inherit; }
  .day-summary {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    margin: var(--sp-4) 0 var(--sp-6);
    padding: 0 var(--sp-1);
  }
  .ring-txt { display: grid; line-height: 1.05; }
  .ring-txt strong { font-family: var(--font-display); font-size: var(--text-lg); }
  .ring-txt span { font-size: var(--text-2xs); color: var(--ink-2); }
  .day-info { display: flex; flex-direction: column; gap: var(--sp-1); min-width: 0; }
  .rank { font-size: var(--text-sm); line-height: 1.3; overflow-wrap: anywhere; }
  .streak { display: inline-flex; align-items: center; gap: var(--sp-1); font-size: var(--text-xs); color: var(--ink-2); }
  .streak :global(svg) { flex-shrink: 0; color: var(--accent); }
  .day-summary :global(.cards-shortcut) {
    flex-shrink: 0;
    display: grid;
    height: auto;
    justify-items: center;
    gap: var(--sp-1);
    margin-left: auto;
    color: var(--accent);
    border-color: var(--line);
    border-radius: var(--r-md);
    padding: var(--sp-2) var(--sp-3);
    font-size: var(--text-xs);
    font-weight: 650;
    box-shadow: var(--shadow-1);
  }
  .plan { margin-top: var(--sp-5); }
  .plan .section-title { flex-wrap: wrap; gap: var(--sp-1) var(--sp-2); }
  @media (max-width: 360px) {
    .hero { padding: var(--sp-5); }
    .day-summary { flex-wrap: wrap; gap: var(--sp-2); }
    .day-info { flex: 1; }
    .day-summary :global(.cards-shortcut) {
      display: flex;
      width: 100%;
      gap: var(--sp-2);
      min-height: 44px;
      font-size: var(--text-sm);
    }
  }
  @media (max-width: 340px) {
    .greet h1 { font-size: var(--text-lg); }
    .greet p { font-size: var(--text-sm); }
    .hero-info { gap: var(--sp-1); }
    .hero-actions { margin-top: var(--sp-2); }
    .hero-info p { line-height: 1.25; }
  }
  :global(.continue) { margin-top: var(--sp-4); }
  .book-ico { width: 40px; height: 40px; border-radius: 12px; display: grid; place-items: center; background: var(--accent-soft); color: var(--accent); flex: 0 0 auto; }
  .pct { font-family: var(--font-display); font-weight: 700; color: var(--accent); }
  .more { display: inline-flex; align-items: center; gap: 4px; font-size: var(--text-sm); font-weight: 600; }
  .explore-more { display: flex; flex-direction: column; gap: var(--sp-6); }
  .explore-more :global(.accent-ico) { color: var(--accent); flex: 0 0 auto; }
  .foot { text-align: center; font-size: var(--text-xs); }
</style>
