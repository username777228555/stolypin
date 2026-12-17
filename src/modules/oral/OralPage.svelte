<script lang="ts">
  import { ChevronRight, MessageSquareText, BookOpen, ListChecks } from '@lucide/svelte';
  import { router } from '$lib/core/router.svelte';
  import PageHeader from '$lib/design/components/PageHeader.svelte';
  import EmptyState from '$lib/design/components/EmptyState.svelte';
  import Button from '$lib/design/components/Button.svelte';
  import { findOralTopic, ORAL_TOPICS, ORAL_FORMAT } from './topics';
  import { hasOralDraft, loadOralDraft } from './draft';
  import OralPractice from './OralPractice.svelte';
  import OralQuestionBank from './OralQuestionBank.svelte';
  import OralTicketOffer from './OralTicketOffer.svelte';
  import { findOralQuestionBank } from './question-bank';

  const id = $derived(router.params.id);
  const topic = $derived(findOralTopic(id));
  const timed = $derived(router.query.get('time') === '1');
  const bank = $derived(!timed && router.query.get('bank') === '1' ? findOralQuestionBank(id) : undefined);
</script>

<div class="page oral-page">
  <PageHeader title={bank ? 'Вопросы к докладу' : 'Устный тур'} eyebrow={bank ? 'Устный тур · практика' : id && timed ? 'По времени · финал 2024/25' : 'Практика · ВсОШ по истории'} back={id ? '/practice/oral' : '/practice'} large={!id} />
  {#if topic && bank}
    {#key topic.id}<OralQuestionBank {topic} {bank} />{/key}
  {:else if topic}
    <OralPractice {topic} {timed} />
  {:else if id}
    <EmptyState title="Тема не найдена" text="Выберите одну из двух тем тренажёра.">
      <Button href="/practice/oral">К темам</Button>
    </EmptyState>
  {:else}
    <section class="intro surface" aria-labelledby="oral-intro">
      <div class="symbols" aria-hidden="true"><BookOpen size={22} /><MessageSquareText size={22} /><ListChecks size={22} /></div>
      <p class="eyebrow">Без таймера и записи звука</p>
      <h2 id="oral-intro">От источника к разговору</h2>
      <p>Подготовьте тезисы, выступите вслух и ответьте на два вопроса. В конце задайте свой вопрос к примеру доклада и сверьтесь с критериями.</p>
    </section>
    <section class="topics" aria-labelledby="oral-topics">
      <h2 id="oral-topics">Выберите тему</h2>
      {#each ORAL_TOPICS as item, i (item.id)}
        {@const resume = hasOralDraft(loadOralDraft(item))}
        <a class="topic surface" href={'#/practice/oral/' + item.id}>
          <span class="index num" aria-hidden="true">{i + 1}</span>
          <span class="content">
            <small class="eyebrow">{item.era}</small>
            <strong>{item.title}</strong>
            <span>{resume ? 'Продолжить репетицию' : 'Начать репетицию'}</span>
          </span>
          <ChevronRight class="arrow" size={18} aria-hidden="true" />
        </a>
      {/each}
      <OralTicketOffer />
    </section>
    <details class="timed-options">
      <summary>Репетиция по времени</summary>
      <p>Необязательный режим по опубликованному финалу {ORAL_FORMAT.season}. У него отдельные черновики. После старта отсчёт не остановится, если выйти с экрана.</p>
      <ul>
        {#each ORAL_TOPICS as item (item.id)}
          {@const active = hasOralDraft(loadOralDraft({ ...item, timed: true }))}
          <li><a href={'#/practice/oral/' + item.id + '?time=1'}>{item.title} <small>{active ? 'Продолжить по времени' : 'По времени'}</small></a></li>
        {/each}
      </ul>
      <OralTicketOffer timed />
    </details>
    <details class="extra-options">
      <summary>Дополнительные вопросы</summary>
      <p>Потренируйтесь отвечать на уточнения. Выберите тему и один вопрос, затем сверьте ответ. Репетиция и её черновик не изменятся.</p>
      <ul>
        {#each ORAL_TOPICS as item (item.id)}
          {@const extra = findOralQuestionBank(item.id)}
          {#if extra}
            <li><a href={'#/practice/oral/' + item.id + '?bank=1'}>{item.title} <small>{extra.questions.length} вопросов · без таймера</small></a></li>
          {/if}
        {/each}
      </ul>
    </details>
    <details class="rules">
      <summary>Как проходил финал {ORAL_FORMAT.season}</summary>
      <dl>
        <div><dt>Подготовка</dt><dd>{ORAL_FORMAT.preparationMinutes} мин</dd></div>
        <div><dt>Доклад</dt><dd>до {ORAL_FORMAT.speechMinutes} мин</dd></div>
        <div><dt>Доклад и ответы вместе</dt><dd>до {ORAL_FORMAT.speechAndAnswersMinutes} мин</dd></div>
        <div><dt>За устный тур</dt><dd>до {ORAL_FORMAT.maxPoints} баллов</dd></div>
      </dl>
      <p>Это опубликованные правила финала {ORAL_FORMAT.season}, а не расписание нового сезона. Тренажёр даёт репетицию без ограничения времени и без оценки жюри.</p>
      <a href={ORAL_FORMAT.url} target="_blank" rel="noopener noreferrer">Лист третьего тура: условия и критерии</a>
    </details>
  {/if}
</div>

<style>
  .oral-page { max-width: min(100%, 720px); overflow-wrap: anywhere; }
  .intro, .topics, .rules, .timed-options, .extra-options { margin-top: var(--sp-4); }
  .intro { padding: clamp(14px, 4vw, 23px); border-radius: var(--r-xl); border: 1px solid var(--line); background: color-mix(in srgb, var(--surface) 92%, var(--accent)); }
  .symbols { color: var(--accent); display: flex; align-items: center; gap: 12px; margin-bottom: 10px; }
  .intro .eyebrow, .content .eyebrow { color: var(--accent); margin: 0; }
  .intro h2 { margin: 5px 0 7px; font-family: var(--font-read); font-size: var(--text-2xl); line-height: 1.16; }
  .intro p:last-child { margin: 0; color: var(--ink-2); font-size: var(--text-sm); max-width: 46ch; }
  .topics { display: grid; gap: 8px; }
  .topics h2 { margin: 0 0 2px; font-size: var(--text-lg); }
  .topic { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 10px; text-decoration: none; padding: 11px 12px; color: var(--ink); border: 1px solid var(--line); border-radius: var(--r-lg); background: var(--surface); }
  .topic:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .index { display: grid; place-items: center; background: var(--accent-soft); color: var(--accent); border-radius: var(--r-full); width: 30px; height: 30px; font-weight: 700; }
  .content { display: grid; gap: 3px; min-width: 0; }
  .content > strong { line-height: 1.22; }
  .content > span { font-size: var(--text-xs); color: var(--ink-2); }
  .topic :global(.arrow) { color: var(--ink-3); }
  .rules { padding: 12px; border: 1px solid var(--line); border-radius: var(--r-lg); background: var(--surface); color: var(--ink-2); font-size: var(--text-sm); }
  .rules summary { cursor: pointer; font-weight: 650; color: var(--ink); }
  .rules dl { display: grid; gap: 5px; margin: 9px 0; }
  .rules dl div { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 3px 12px; }
  .rules dd { margin: 0; font-weight: 700; color: var(--ink); }
  .rules p { margin: 8px 0; }
  .rules a { color: var(--accent); text-decoration: underline; text-underline-offset: .17em; }
  .timed-options, .extra-options { padding: 11px 12px; border: 1px solid var(--line); border-radius: var(--r-lg); background: var(--surface); color: var(--ink-2); font-size: var(--text-sm); }
  :is(.timed-options, .extra-options) summary { cursor: pointer; color: var(--ink); font-weight: 650; }
  :is(.timed-options, .extra-options) p { margin: 8px 0; }
  :is(.timed-options, .extra-options) ul { padding: 0; margin: 7px 0 0; list-style: none; display: grid; gap: 5px; }
  :is(.timed-options, .extra-options) a { padding: 6px 8px; min-height: 44px; display: grid; align-content: center; border: 1px solid var(--line); border-radius: var(--r-md); color: var(--ink); text-decoration: none; font-weight: 650; }
  .extra-options { border-color: var(--line-strong); }
  .extra-options summary { min-height: 44px; display: list-item; padding-block: 9px; }
  :is(.timed-options, .extra-options) a small { color: var(--accent); font-weight: 520; }
</style>
