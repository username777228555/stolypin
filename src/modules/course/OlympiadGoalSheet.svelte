<script lang="ts">
  import { onMount } from 'svelte';
  import { CalendarDays, Check, Compass, Flame, RotateCcw, Target } from '@lucide/svelte';
  import Button from '$lib/design/components/Button.svelte';
  import Chip from '$lib/design/components/Chip.svelte';
  import { kb } from '$lib/core/content/kb.svelte';
  import { settings, type OlympiadGoal, type OlympiadTrack } from '$lib/core/settings.svelte';
  import { closeSheet, toast } from '$lib/core/ui.svelte';
  import { pluralN, WORDS } from '$lib/core/utils/format';
  import { courseState, type LessonState } from './progress';
  import { epochExamState } from './epoch-exam-store';
  import type { EpochExamMap } from './epoch-exam';
  import {
    OLYMPIAD_TRACKS,
    computeOlympiadPlan,
    formatGoalDate,
    offsetIsoDate,
  } from './olymp-plan';

  let kind = $state<OlympiadTrack>(settings.olympiad?.kind ?? 'vsosh');
  let date = $state<string>(settings.olympiad?.date ?? '');
  let prog = $state<Record<string, LessonState>>({});
  let exams = $state<EpochExamMap>({});

  onMount(async () => {
    const [st, ex] = await Promise.all([courseState(), epochExamState()]);
    prog = st;
    exams = ex;
  });

  const draftGoal = $derived<OlympiadGoal>({
    kind,
    date: date.trim() || undefined,
  });

  const preview = $derived(
    computeOlympiadPlan({
      goal: draftGoal,
      periods: kb.periods,
      lessons: kb.lessons,
      state: prog,
      exams,
    }),
  );

  const presets = [
    { label: 'Через 30 дней', val: offsetIsoDate(30) },
    { label: 'Через 3 мес.', val: offsetIsoDate(90) },
    { label: 'Через полгода', val: offsetIsoDate(180) },
    { label: 'Без даты', val: '' },
  ];

  function save() {
    settings.olympiad = draftGoal;
    toast(`Маршрут «${preview.track?.short ?? 'Курс'}» сохранён`, 'success');
    closeSheet();
  }

  function clear() {
    settings.olympiad = null;
    toast('Цель маршрута сброшена');
    closeSheet();
  }
</script>

<div class="og">
  <p class="muted intro">
    Выберите формат подготовки и дату тура — приложение рассчитает недельный ритм по основному курсу,
    проектам и слепым картам, а за неделю до олимпиады переключится в мягкий режим повторения.
  </p>

  <div class="tracks" role="radiogroup" aria-label="Цель подготовки">
    {#each OLYMPIAD_TRACKS as t (t.id)}
      {@const active = kind === t.id}
      <button
        type="button"
        class="track"
        class:active
        role="radio"
        aria-checked={active}
        onclick={() => (kind = t.id)}
      >
        <span class="t-ico" aria-hidden="true">
          {#if t.id === 'vsosh'}<Flame size={17} />{:else if t.id === 'list'}<Target size={17} />{:else}<Compass size={17} />{/if}
        </span>
        <span class="grow t-txt">
          <strong>{t.title}</strong>
          <small>{t.subtitle}</small>
        </span>
        <span class="t-chk" aria-hidden="true">{#if active}<Check size={15} />{/if}</span>
      </button>
    {/each}
  </div>

  <div class="date-block">
    <label class="date-lbl" for="olymp-date">
      <CalendarDays size={15} />
      <span>Дата ближайшего тура</span>
      <small class="muted">(необязательно)</small>
    </label>
    <input
      id="olymp-date"
      class="date-inp"
      type="date"
      bind:value={date}
      min={offsetIsoDate(0)}
    />
    <div class="presets">
      {#each presets as p (p.label)}
        <Chip size="sm" selected={date === p.val} onclick={() => (date = p.val)}>{p.label}</Chip>
      {/each}
    </div>
  </div>

  <div class="preview" class:sprint={preview.phase === 'sprint'}>
    <div class="pv-top">
      <span class="eyebrow">Ваш ритм</span>
      {#if preview.daysLeft !== null && preview.daysLeft >= 0}
        <span class="pv-days num">
          {preview.daysLeft === 0 ? 'Сегодня' : `через ${pluralN(preview.daysLeft, WORDS.day)}`}
          {#if draftGoal.date} · {formatGoalDate(draftGoal.date)}{/if}
        </span>
      {/if}
    </div>
    <strong class="pv-rhythm">{preview.rhythmLine}</strong>
    <p class="pv-hint">{preview.todayHint}</p>
    {#if preview.coreTotal > 0}
      <small class="muted">
        В основном курсе осталось {pluralN(preview.remainingLessons, WORDS.lesson)} из {preview.coreTotal}
        {#if preview.remainingExams > 0} · {pluralN(preview.remainingExams, WORDS.exam)}{/if}
      </small>
    {/if}
  </div>

  <div class="acts">
    <Button full onclick={save}>Сохранить маршрут</Button>
    {#if settings.olympiad}
      <Button full variant="secondary" icon={RotateCcw} onclick={clear}>Сбросить цель</Button>
    {/if}
  </div>
</div>

<style>
  .og { display: flex; flex-direction: column; gap: var(--sp-4); padding: var(--sp-1) 0 var(--sp-2); }
  .intro { margin: 0; font-size: var(--text-sm); line-height: 1.45; }

  .tracks { display: flex; flex-direction: column; gap: 8px; }
  .track {
    display: flex;
    align-items: flex-start;
    gap: 11px;
    width: 100%;
    padding: 11px 12px;
    border-radius: var(--r-md);
    border: 1.5px solid var(--line);
    background: var(--surface);
    color: var(--ink);
    text-align: left;
    cursor: pointer;
    transition: border-color var(--dur-2), background var(--dur-2);
  }
  .track.active {
    border-color: var(--accent);
    background: color-mix(in srgb, var(--accent-soft) 55%, var(--surface));
  }
  .t-ico {
    width: 32px;
    height: 32px;
    flex: none;
    border-radius: 9px;
    display: grid;
    place-items: center;
    background: var(--surface-2);
    color: var(--ink-2);
  }
  .track.active .t-ico { background: var(--accent); color: var(--on-accent); }
  .t-txt { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .t-txt strong { font-size: var(--text-sm); line-height: 1.25; }
  .t-txt small { font-size: var(--text-xs); color: var(--ink-3); line-height: 1.35; }
  .t-chk {
    width: 20px;
    height: 20px;
    flex: none;
    border-radius: 50%;
    display: grid;
    place-items: center;
    border: 1.5px solid var(--line-strong);
    color: var(--on-accent);
    margin-top: 2px;
  }
  .track.active .t-chk { background: var(--accent); border-color: var(--accent); }

  .date-block { display: flex; flex-direction: column; gap: 8px; }
  .date-lbl { display: inline-flex; align-items: center; gap: 6px; font-size: var(--text-sm); font-weight: 600; color: var(--ink); }
  .date-lbl small { font-weight: 400; }
  .date-inp {
    width: 100%;
    padding: 10px 12px;
    border-radius: var(--r-md);
    border: 1px solid var(--line-strong);
    background: var(--surface);
    color: var(--ink);
    font-family: var(--font-ui);
    font-size: var(--text-sm);
  }
  .presets { display: flex; flex-wrap: wrap; gap: 6px; }

  .preview {
    display: flex;
    flex-direction: column;
    gap: 5px;
    padding: 12px 14px;
    border-radius: var(--r-md);
    background: var(--gold-soft);
    border: 1px solid color-mix(in srgb, var(--gold) 35%, var(--line));
  }
  .preview.sprint {
    background: color-mix(in srgb, var(--accent-soft) 65%, var(--surface));
    border-color: color-mix(in srgb, var(--accent) 40%, var(--line));
  }
  .pv-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
  .pv-days { font-size: var(--text-xs); font-weight: 650; color: var(--accent); }
  .pv-rhythm { font-size: var(--text-md); line-height: 1.3; color: var(--ink); }
  .pv-hint { margin: 0; font-size: var(--text-xs); color: var(--ink-2); line-height: 1.4; }

  .acts { display: flex; flex-direction: column; gap: 8px; }
</style>
