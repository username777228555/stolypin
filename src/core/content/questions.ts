/** Olympiad-style question generators over the knowledge base. */
import { kb } from './kb.svelte';
import type { EventItem, PersonItem, Question, QuestionType, SourceItem } from './schema';
import { CULTURE_KIND_LABELS } from './schema';
import { centuryLabel, century, formatEventDate, formatYear, toRoman } from '../utils/format';
import { pick, sample, shuffle, type Rng } from '../utils/random';
import { quizTitle as qt } from './titles';
import { personAnswerForms } from './answers';
import { reignName } from './rulers';
import type { Skill } from '../mastery';

export interface GenOptions {
  periods?: string[];
  count: number;
  types?: QuestionType[];
  /** Only generators training these skills («Карта знаний» → train a weak cell). */
  skills?: Skill[];
  /** Only these generators (a drill, see DRILLS). */
  gens?: string[];
  rng?: Rng;
  minImportance?: 1 | 2 | 3;
}

export type GeneratedQuestion = Question & { entity?: string; period?: string; skill?: Skill };

type Gen = (ctx: Ctx) => GeneratedQuestion | null;

interface Ctx {
  rng: Rng;
  events: EventItem[];
  persons: PersonItem[];
  periods: string[] | undefined;
}

const imp = (x: { importance?: number }) => x.importance ?? 2;
/** Wraps a title in guillemets unless it already has them (book titles often do). */
const q = (s: string) => (/^«.*»$/.test(s.trim()) ? s.trim() : `«${s.trim()}»`);
const nameOf = (p: PersonItem) => p.short ?? p.name;
const causesOf = (id: string) => kb.edges.filter((ed) => ed.type === 'cause' && ed.to === id).map((ed) => ed.from);
/** The card's picture can go with a question: it has one, and the picture does not name the answer (`imageQuiz: false`). */
const shows = (x: { image?: string; imageQuiz?: boolean }) => !!x.image && x.imageQuiz !== false;
const fig = (x: { id: string; image?: string; imageQuiz?: boolean }) => (shows(x) ? { figure: x.id } : {});
/** Works of culture told by sight (as in the «Галерея» quiz); books and music are not. */
const SEEN_KINDS = new Set(['painting', 'icon', 'sculpture', 'architecture', 'applied']);

/** «Почему?» — the causes of one event as an extended-answer question (null if the graph knows no cause of it). */
export function whyQuestion(eventId: string): GeneratedQuestion | null {
  const ent = kb.get(eventId);
  if (ent?.kind !== 'event') return null;
  const e = ent.item;
  const causes = causesOf(e.id).slice(0, 6);
  if (!causes.length) return null;
  return {
    type: 'open', prompt: `Назовите причины события ${q(qt(e))} (${formatYear(e.year)}) и кратко поясните, как каждая из них к нему привела.`,
    answer: `Причины:\n${causes.map((c, i) => `${i + 1}. ${brief(c)}`).join('\n')}\n\n${e.summary}`,
    criteria: [...causes.map((c) => `Названа причина: ${kb.title(c)}`), ...(causes.length < 3 ? ['Объяснено, как причины привели к событию'] : [])],
    explain: e.summary, entity: e.id, period: e.period, skill: 'analysis',
  };
}

/** People linked to an event (its `persons` and participant/leader links). */
function peopleOf(e: EventItem): PersonItem[] {
  const ids = new Set([...(e.persons ?? []), ...kb.edges.filter((ed) => ed.to === e.id && (ed.type === 'participant' || ed.type === 'leader')).map((ed) => ed.from)]);
  return [...ids].map((id) => kb.get(id)).filter((x) => x?.kind === 'person').map((x) => x!.item as PersonItem);
}
/** Excerpts of historical documents (хрестоматия); books of the «Книжная полка» (with a file name in `note`) are not sources to quiz on. */
const docs = (periods: string[] | undefined): SourceItem[] =>
  kb.sources.filter((s) => !s.note && s.excerpt && (!periods?.length || periods.includes(s.period)));
/** «Повесть временных лет (о дани хазарам)» → «Повесть временных лет»: several excerpts of one document share the answer. */
const baseTitle = (t: string) => t.replace(/\s*\([^)]*\)\s*$/, '').trim();
const aboutSource = (s: SourceItem) => `${baseTitle(s.title)}${s.year ? `, ${s.circa ? 'около ' : ''}${formatYear(s.year)}` : ''}${s.authorName ? `. ${s.authorName}` : ''}.`;
/** «Название (год) — первое предложение статьи»: a line of a model answer built from the knowledge base. */
function brief(id: string): string {
  const x = kb.get(id);
  if (!x) return kb.title(id);
  const it = x.item as { summary?: string; definition?: string; year?: number };
  const text = (it.summary ?? it.definition ?? '').match(/^.+?[.!?](?=\s|$)/)?.[0] ?? '';
  return `${kb.title(id)}${it.year ? ` (${formatYear(it.year)})` : ''}${text ? ` — ${text}` : ''}`;
}

function distinctYears(events: EventItem[], n: number, rng: Rng, minGap = 1): EventItem[] | null {
  const out: EventItem[] = [];
  for (const e of shuffle(events, rng)) {
    if (out.every((o) => Math.abs(o.year - e.year) >= minGap)) out.push(e);
    if (out.length === n) return out;
  }
  return null;
}

function yearOptions(year: number, pool: EventItem[], rng: Rng): number[] {
  const opts = new Set<number>([year]);
  for (const e of shuffle(pool, rng)) {
    if (opts.size >= 4) break;
    if (Math.abs(e.year - year) >= 2 && Math.abs(e.year - year) <= 60) opts.add(e.year);
  }
  while (opts.size < 4) {
    const delta = Math.round((rng() * 30 + 2) * (rng() < 0.5 ? -1 : 1));
    opts.add(year + delta);
  }
  return shuffle([...opts], rng);
}

const G: Record<string, Gen> = {
  yearChoice({ rng, events }) {
    const e = pick(events, rng);
    if (!e) return null;
    const opts = yearOptions(e.year, events, rng);
    return {
      type: 'single', prompt: `В каком году: ${q(qt(e))}?`, options: opts.map((y) => formatYear(y)),
      answer: opts.indexOf(e.year), explain: `${formatEventDate(e)}. ${e.summary}`, entity: e.id, period: e.period,
    };
  },
  yearInput({ rng, events }) {
    const e = pick(events.filter((x) => imp(x) >= 2), rng) ?? pick(events, rng);
    if (!e) return null;
    return {
      type: 'year', prompt: `Укажите год: ${q(qt(e))}`, answer: e.year, tolerance: e.circa ? 3 : 0,
      explain: `${formatEventDate(e)}. ${e.summary}`, entity: e.id, period: e.period,
    };
  },
  earliest({ rng, events }) {
    const set = distinctYears(events, 4, rng);
    if (!set) return null;
    const first = set.reduce((a, b) => (a.year <= b.year ? a : b));
    return {
      type: 'single', prompt: 'Какое из этих событий произошло раньше остальных?', options: set.map(qt),
      answer: set.indexOf(first), explain: [...set].sort((a, b) => a.year - b.year).map((e) => `${formatYear(e.year)} — ${e.title}`).join('; '),
    };
  },
  order({ rng, events }) {
    const byPeriod = new Map<string, EventItem[]>();
    for (const e of events) byPeriod.set(e.period, [...(byPeriod.get(e.period) ?? []), e]);
    const groups = [...byPeriod.values()].filter((g) => g.length >= 5);
    const pool = groups.length ? pick(groups, rng) : events;
    const set = distinctYears(pool, 4, rng, 2);
    if (!set) return null;
    const sorted = [...set].sort((a, b) => a.year - b.year);
    return {
      type: 'order', prompt: 'Расположите события в хронологическом порядке', items: sorted.map(qt),
      explain: sorted.map((e) => `${formatYear(e.year)} — ${e.title}`).join('; '),
    };
  },
  matchYears({ rng, events }) {
    const set = distinctYears(events, 4, rng, 2);
    if (!set) return null;
    return {
      type: 'match', prompt: 'Установите соответствие между событиями и годами',
      pairs: set.map((e) => [qt(e), formatYear(e.year)] as [string, string]),
      explain: set.map((e) => `${qt(e)} — ${formatYear(e.year)}`).join('; '),
    };
  },
  matchPersons({ rng, events }) {
    const used = new Set<string>();
    const pairs: [string, string][] = [];
    for (const e of shuffle(events.filter((x) => x.persons?.length), rng)) {
      const pid = e.persons!.find((id) => !used.has(id) && kb.get(id)?.kind === 'person');
      if (!pid) continue;
      const title = kb.title(pid);
      if (pairs.some((p) => p[1] === e.title || p[0] === title)) continue;
      used.add(pid);
      pairs.push([title, e.title]);
      if (pairs.length === 4) break;
    }
    if (pairs.length < 4) return null;
    return { type: 'match', prompt: 'Соотнесите исторических деятелей и события, в которых они участвовали', pairs, explain: pairs.map((p) => `${p[0]} — ${p[1]}`).join('; ') };
  },
  whoByHints({ rng, persons }) {
    const withHints = persons.filter((p) => (p.hints?.length ?? 0) >= 2);
    const p = pick(withHints, rng);
    if (!p) return null;
    const others = sample(persons.filter((x) => x.id !== p.id && nameOf(x) !== nameOf(p)), 3, rng);
    if (others.length < 3) return null;
    const opts = shuffle([p, ...others], rng);
    return {
      type: 'single', prompt: 'О ком идёт речь?', excerpt: p.hints!.slice(-3).join(' '), options: opts.map(nameOf),
      answer: opts.indexOf(p), explain: `${p.name} — ${p.role}. ${p.summary}`, entity: p.id, period: p.periods[0],
    };
  },
  hints({ rng, persons }) {
    const p = pick(persons.filter((x) => (x.hints?.length ?? 0) >= 3), rng);
    if (!p) return null;
    return {
      type: 'hints', prompt: 'Кто это? Чем меньше подсказок — тем больше баллов', hints: p.hints!,
      answers: [p.short ?? p.name, ...personAnswerForms(p)],
      explain: `${p.name} — ${p.role}. ${p.summary}`, entity: p.id, period: p.periods[0],
    };
  },
  termChoice({ rng, periods }) {
    const terms = kb.terms.filter((t) => !periods || t.periods?.some((p) => periods.includes(p)));
    const t = pick(terms, rng);
    if (!t) return null;
    const others = sample(terms.filter((x) => x.id !== t.id), 3, rng);
    if (others.length < 3) return null;
    const opts = shuffle([t, ...others], rng);
    return {
      type: 'single', prompt: 'Как называется это понятие?', excerpt: t.definition, options: opts.map((x) => x.term),
      answer: opts.indexOf(t), explain: `${t.term} — ${t.definition}`, entity: t.id, period: t.periods?.[0],
    };
  },
  termText({ rng, periods }) {
    const terms = kb.terms.filter((t) => !periods || t.periods?.some((p) => periods.includes(p)));
    const t = pick(terms, rng);
    if (!t) return null;
    return {
      type: 'text', prompt: 'Назовите термин по определению', excerpt: t.definition, answers: [t.term, ...(t.aliases ?? [])],
      explain: `${t.term} — ${t.definition}`, entity: t.id, period: t.periods?.[0],
    };
  },
  cultureCentury({ rng, periods }) {
    const pool = kb.culture.filter((c) => !periods || periods.includes(c.period));
    const c = pick(pool, rng);
    if (!c) return null;
    const cen = century(c.year);
    const opts = new Set<number>([cen]);
    while (opts.size < 4) {
      const d = Math.floor(rng() * 7) - 3;
      if (cen + d >= 1 && cen + d <= 21) opts.add(cen + d);
    }
    const list = shuffle([...opts], rng);
    return {
      type: 'single', prompt: `К какому веку относится памятник ${q(c.title)}?`, options: list.map((x) => `${toRoman(x)} век`),
      answer: list.indexOf(cen), explain: `${c.title} (${CULTURE_KIND_LABELS[c.kind].toLowerCase()}) — ${c.circa ? centuryLabel(c.year) : formatYear(c.year)}. ${c.summary}`,
      entity: c.id, period: c.period, ...fig(c),
    };
  },
  cultureAuthor({ rng, periods }) {
    const withAuthor = kb.culture.filter((c) => (c.authors?.length || c.authorName) && (!periods || periods.includes(c.period)));
    const c = pick(withAuthor, rng);
    if (!c) return null;
    const author = c.authors?.length ? kb.title(c.authors[0]!) : c.authorName!;
    const candidates = new Set<string>();
    for (const x of shuffle(kb.culture, rng)) {
      const a = x.authors?.length ? kb.title(x.authors[0]!) : x.authorName;
      if (a && a !== author) candidates.add(a);
    }
    for (const p of shuffle(kb.persons.filter((p) => p.tags?.some((t) => ['culture', 'artist', 'writer', 'science'].includes(t))), rng)) {
      if (nameOf(p) !== author) candidates.add(nameOf(p));
    }
    const others = [...candidates].slice(0, 3);
    if (others.length < 3) return null;
    const opts = shuffle([author, ...others], rng);
    return { type: 'single', prompt: `Кто автор (создатель) памятника ${q(c.title)}?`, options: opts, answer: opts.indexOf(author), explain: c.summary, entity: c.id, period: c.period, ...fig(c) };
  },
  // ——— По изображению (как на олимпиадах): памятник, событие, человек ———
  pictureCulture({ rng, periods }) {
    const c = pick(kb.culture.filter((x) => shows(x) && SEEN_KINDS.has(x.kind) && (!periods || periods.includes(x.period))), rng);
    if (!c) return null;
    // Distractors of the same kind and close in time: telling one church from another is the skill.
    const near = [...new Set(kb.culture.filter((x) => x.kind === c.kind && x.title !== c.title)
      .sort((a, b) => Math.abs(a.year - c.year) - Math.abs(b.year - c.year)).map((x) => x.title))].slice(0, 8);
    if (near.length < 3) return null;
    const options = shuffle([c.title, ...sample(near, 3, rng)], rng);
    return {
      type: 'single', prompt: 'Что изображено?', figure: c.id, options, answer: options.indexOf(c.title),
      explain: `${c.title} (${CULTURE_KIND_LABELS[c.kind].toLowerCase()}, ${c.circa ? centuryLabel(c.year) : formatYear(c.year)}). ${c.summary}`,
      entity: c.id, period: c.period,
    };
  },
  pictureEvent({ rng, events }) {
    const e = pick(events.filter((x) => shows(x) && x.scope !== 'world'), rng);
    if (!e) return null;
    // Not the same year and not linked to it (a battle of the same war): one picture, one answer.
    const linked = new Set(kb.neighbors(e.id).map((n) => n.id));
    const near = [...new Set(kb.events.filter((x) => x.scope !== 'world' && !linked.has(x.id) && Math.abs(x.year - e.year) >= 2 && qt(x) !== qt(e))
      .sort((a, b) => Math.abs(a.year - e.year) - Math.abs(b.year - e.year)).map(qt))].slice(0, 10);
    if (near.length < 3) return null;
    const options = shuffle([qt(e), ...sample(near, 3, rng)], rng);
    return {
      type: 'single', prompt: 'С каким событием связано это изображение?', figure: e.id, options, answer: options.indexOf(qt(e)),
      explain: `${formatEventDate(e)}. ${e.summary}`, entity: e.id, period: e.period,
    };
  },
  picturePerson({ rng, persons }) {
    // Portraits from the late XVII century on: older pictures (icons, miniatures, the «Титулярник») mostly write the name.
    const p = pick(persons.filter((x) => shows(x) && (x.born ?? 0) >= 1640), rng);
    if (!p?.born) return null;
    // Distractors of the same occupation and generation: a general among generals, a writer among writers.
    const near = [...new Set(kb.persons.filter((x) => x.born && nameOf(x) !== nameOf(p) && x.tags?.some((t) => p.tags?.includes(t)))
      .sort((a, b) => Math.abs(a.born! - p.born!) - Math.abs(b.born! - p.born!)).map(nameOf))].slice(0, 10);
    if (near.length < 3) return null;
    const options = shuffle([nameOf(p), ...sample(near, 3, rng)], rng);
    return {
      type: 'single', prompt: 'Кто изображён?', figure: p.id, options, answer: options.indexOf(nameOf(p)),
      explain: `${p.name} — ${p.role}. ${p.summary}`, entity: p.id, period: p.periods[0],
    };
  },
  multiplePeriod({ rng, events, periods }) {
    const target = periods?.length ? pick(periods, rng) : pick(kb.periods, rng).id;
    const inside = kb.events.filter((e) => e.period === target);
    const outside = kb.events.filter((e) => e.period !== target && (!periods || periods.length < 2 || !periods.includes(e.period)));
    if (inside.length < 3 || outside.length < 3 || !events.length) return null;
    const k = 2 + Math.floor(rng() * 2);
    const ins = sample(inside, k, rng);
    const outs = sample(outside, 5 - k, rng);
    const opts = shuffle([...ins, ...outs], rng);
    const period = kb.periodById.get(target)!;
    return {
      type: 'multiple', prompt: `Какие события относятся к периоду ${q(period.title)} (${period.range})?`, options: opts.map(qt),
      answers: opts.map((e, i) => (ins.includes(e) ? i : -1)).filter((i) => i >= 0),
      explain: opts.map((e) => `${qt(e)} — ${formatYear(e.year)}`).join('; '),
    };
  },
  errors({ rng, events, persons }) {
    const e = pick(events.filter((x) => x.persons?.some((id) => kb.get(id)?.kind === 'person')), rng);
    if (!e) return null;
    const pid = e.persons!.find((id) => kb.get(id)?.kind === 'person')!;
    const person = kb.title(pid);
    const period = kb.periodById.get(e.period)!;
    const wrongYear = rng() < 0.6;
    const wrongPerson = !wrongYear || rng() < 0.4;
    const altYear = e.year + (Math.floor(rng() * 25) + 3) * (rng() < 0.5 ? -1 : 1);
    const alt = pick(persons.filter((p) => p.id !== pid && !e.persons!.includes(p.id)), rng);
    const usePerson = wrongPerson && alt;
    return {
      type: 'errors', prompt: 'Найдите ошибки в тексте (нажмите на неверные фрагменты)',
      segments: [
        { text: `${q(qt(e))} — `, wrong: false },
        { text: `событие ${formatYear(wrongYear ? altYear : e.year)} года`, wrong: wrongYear, fix: `${formatYear(e.year)} год` }, // plural-ok: «1812 года» — год, а не количество
        { text: `, относится к периоду «${period.short}»`, wrong: false },
        { text: `; его участник — ${usePerson ? nameOf(alt) : person}.`, wrong: !!usePerson, fix: person },
      ],
      explain: `${formatEventDate(e)}. ${e.summary}`, entity: e.id, period: e.period,
    };
  },
  // ——— Развёрнутый ответ: criteria come from the graph (cause links, events of a person) ———
  openCauses({ rng, events }) {
    const e = pick(events.filter((x) => causesOf(x.id).length >= 2), rng);
    return e ? whyQuestion(e.id) : null;
  },
  openResults({ rng, events }) {
    const withResults = events.filter((e) => kb.edges.filter((ed) => ed.type === 'cause' && ed.from === e.id).length >= 2);
    const e = pick(withResults, rng);
    if (!e) return null;
    const results = kb.edges.filter((ed) => ed.type === 'cause' && ed.from === e.id).map((ed) => ed.to).slice(0, 6);
    return {
      type: 'open', prompt: `Каковы последствия события ${q(qt(e))} (${formatYear(e.year)})? Назовите их и объясните связь.`,
      answer: `${e.summary}\n\nПоследствия:\n${results.map((r, i) => `${i + 1}. ${brief(r)}`).join('\n')}`,
      criteria: results.map((r) => `Названо последствие: ${kb.title(r)}`), explain: e.summary, entity: e.id, period: e.period,
    };
  },
  openPerson({ rng, persons }) {
    const deeds = (p: PersonItem) => {
      const ids = new Set([
        ...kb.events.filter((e) => e.persons?.includes(p.id)).map((e) => e.id),
        ...kb.edges.filter((ed) => (ed.type === 'leader' || ed.type === 'participant') && ed.from === p.id).map((ed) => ed.to),
      ]);
      return [...ids].map((id) => kb.get(id)).filter((x) => x?.kind === 'event').map((x) => x!.item as EventItem).sort((a, b) => a.year - b.year);
    };
    const p = pick(persons.filter((x) => deeds(x).length >= 3), rng);
    if (!p) return null;
    const list = deeds(p);
    const shown = sample(list, Math.min(5, list.length), rng).sort((a, b) => a.year - b.year);
    return {
      type: 'open', prompt: `Охарактеризуйте деятельность исторического лица: ${p.name}. Назовите не менее трёх связанных событий и оцените роль в истории.`,
      answer: `${p.summary}\n\n${shown.map((e, i) => `${i + 1}. ${brief(e.id)}`).join('\n')}`,
      criteria: [...shown.map((e) => `Названо событие: ${qt(e)} (${formatYear(e.year)})`), 'Дана оценка роли с опорой на факты'],
      explain: p.summary, entity: p.id, period: p.periods[0],
    };
  },
  // ——— Источники (хрестоматия): узнать документ, год, автора, событие по отрывку ———
  sourceWhich({ rng, periods }) {
    const pool = docs(periods);
    const src = pick(pool, rng);
    if (!src) return null;
    const right = baseTitle(src.title);
    const others = [...new Set(docs(undefined).filter((d) => baseTitle(d.title) !== right).sort((a, b) => Math.abs((a.year ?? 0) - (src.year ?? 0)) - Math.abs((b.year ?? 0) - (src.year ?? 0))).slice(0, 10).map((d) => baseTitle(d.title)))];
    if (others.length < 3) return null;
    const options = shuffle([right, ...sample(others, 3, rng)], rng);
    return {
      type: 'single', prompt: 'Из какого источника этот отрывок?', excerpt: src.excerpt, options, answer: options.indexOf(right),
      explain: aboutSource(src), entity: src.id, period: src.period,
    };
  },
  sourceYear({ rng, periods }) {
    const src = pick(docs(periods).filter((d) => d.year), rng);
    if (!src?.year) return null;
    return {
      type: 'year', prompt: 'Когда создан источник, из которого взят этот отрывок?', excerpt: src.excerpt, answer: src.year,
      tolerance: src.circa ? 15 : src.year < 1700 ? 5 : 2, explain: aboutSource(src), entity: src.id, period: src.period,
    };
  },
  sourceAuthor({ rng, periods }) {
    const src = pick(docs(periods).filter((d) => d.author && kb.get(d.author)?.kind === 'person'), rng);
    const person = src?.author ? kb.get(src.author) : undefined;
    if (!src || person?.kind !== 'person') return null;
    return {
      type: 'text', prompt: 'Кто автор этого источника (или по чьему повелению он создан)?', excerpt: src.excerpt,
      answers: personAnswerForms(person.item), explain: aboutSource(src), entity: src.id, period: src.period,
    };
  },
  sourceEvent({ rng, periods }) {
    const withEvent = docs(periods).flatMap((d) => kb.edges.filter((ed) => ed.from === d.id && kb.get(ed.to)?.kind === 'event').map((ed) => ({ d, e: kb.get(ed.to)!.item as EventItem })));
    const hit = pick(withEvent, rng);
    if (!hit) return null;
    const near = kb.events.filter((e) => e.id !== hit.e.id && e.scope !== 'world').sort((a, b) => Math.abs(a.year - hit.e.year) - Math.abs(b.year - hit.e.year)).slice(0, 10);
    const options = shuffle([qt(hit.e), ...sample(near, 3, rng).map(qt)], rng);
    return {
      type: 'single', prompt: 'С каким событием связан этот источник?', excerpt: hit.d.excerpt, options, answer: options.indexOf(qt(hit.e)),
      explain: `${aboutSource(hit.d)} Событие: ${qt(hit.e)} (${formatYear(hit.e.year)}).`, entity: hit.d.id, period: hit.d.period,
    };
  },
  sourceByClues({ rng, periods }) {
    const src = pick(docs(periods).filter((d) => (d.clues?.length ?? 0) >= 2), rng);
    if (!src) return null;
    return {
      type: 'hints', prompt: 'Узнайте источник по подсказкам', hints: src.clues!.slice(0, 5), answers: [baseTitle(src.title)],
      explain: aboutSource(src), entity: src.id, period: src.period,
    };
  },
  // ——— Ряды (классика ВсОШ): что объединяет, кто или что лишнее ———
  seriesEvent({ rng, events }) {
    const withPeople = events.filter((e) => e.scope !== 'world').map((e) => ({ e, ps: peopleOf(e) })).filter((x) => x.ps.length >= 3);
    const hit = pick(withPeople, rng);
    if (!hit) return null;
    const names = sample(hit.ps, 3, rng).map(nameOf);
    const near = kb.events.filter((e) => e.id !== hit.e.id && e.scope !== 'world').sort((a, b) => Math.abs(a.year - hit.e.year) - Math.abs(b.year - hit.e.year)).slice(0, 10);
    const options = shuffle([qt(hit.e), ...sample(near, 3, rng).map(qt)], rng);
    return {
      type: 'single', prompt: `Что объединяет этот ряд: ${names.join(', ')}?`, options, answer: options.indexOf(qt(hit.e)),
      explain: `Все они — участники события ${q(qt(hit.e))} (${formatYear(hit.e.year)}).`, entity: hit.e.id, period: hit.e.period,
    };
  },
  oddPerson({ rng, events }) {
    const withPeople = events.filter((e) => e.scope !== 'world').map((e) => ({ e, ps: peopleOf(e) })).filter((x) => x.ps.length >= 3);
    const hit = pick(withPeople, rng);
    if (!hit) return null;
    const three = sample(hit.ps, 3, rng);
    const lo = Math.min(...three.map((p) => p.born ?? hit.e.year - 40));
    // The odd one lived in another time, so the row has a single answer.
    const odd = pick(kb.persons.filter((p) => !hit.ps.includes(p) && p.born && (p.born > hit.e.year + 10 || (p.died ?? p.born + 60) < lo)), rng);
    if (!odd) return null;
    const options = shuffle([...three, odd].map(nameOf), rng);
    return {
      type: 'single', prompt: 'Кто лишний в ряду?', options, answer: options.indexOf(nameOf(odd)),
      explain: `${three.map(nameOf).join(', ')} — участники события ${q(qt(hit.e))} (${formatYear(hit.e.year)}); ${nameOf(odd)} жил в другое время (${odd.born ?? '?'}–${odd.died ?? '?'}).`,
      entity: hit.e.id, period: hit.e.period,
    };
  },
  oddTerm({ rng, periods }) {
    const pool = kb.terms.filter((t) => t.periods?.length);
    const pid = pick(periods ?? kb.periods.map((p) => p.id), rng);
    const own = pool.filter((t) => t.periods!.includes(pid!));
    const period = kb.periodById.get(pid ?? '');
    if (own.length < 3 || !period) return null;
    const far = pool.filter((t) => t.periods!.every((x) => { const p = kb.periodById.get(x); return p && (p.from > period.to + 50 || p.to < period.from - 50); }));
    const odd = pick(far, rng);
    if (!odd) return null;
    const three = sample(own, 3, rng);
    const options = shuffle([...three, odd].map((t) => t.term), rng);
    return {
      type: 'single', prompt: `Какое понятие лишнее в ряду (не относится к эпохе «${period.short}»)?`, options, answer: options.indexOf(odd.term),
      explain: `${odd.term} — ${odd.definition}`, entity: odd.id, period: pid,
    };
  },
  // ——— Где: место события (подготовка к заданиям с картой) ———
  placeChoice({ rng, events }) {
    // Moscow and «Россия» are answers one guesses; one city under several names must not be a distractor of itself.
    const SAME = [['Санкт-Петербург', 'Петроград', 'Ленинград'], ['Царицын', 'Сталинград', 'Волгоград'], ['Новгород', 'Великий Новгород']];
    const key = (pl: string) => SAME.find((g) => g.includes(pl))?.[0] ?? pl;
    const ok = (pl?: string): pl is string => !!pl && !/[,;]/.test(pl) && pl !== 'Россия' && pl !== 'Москва';
    // «Ям-Запольский мир» — «Ям-Запольский», «Цусимское сражение» — «Цусимский пролив»: the title gives it away.
    const inTitle = (x: EventItem) => x.place!.toLowerCase().split(/[\s-]+/).some((w) => w.length >= 4 && x.title.toLowerCase().includes(w.slice(0, Math.max(3, w.length - 2))));
    const e = pick(events.filter((x) => ok(x.place) && imp(x) >= 2 && !inTitle(x)), rng);
    if (!e) return null;
    const near = [...new Set(kb.events.filter((x) => ok(x.place) && key(x.place) !== key(e.place!) && Math.abs(x.year - e.year) <= 150).map((x) => x.place!))];
    const others = sample(near, 3, rng);
    if (others.length < 3 || new Set(others.map(key)).size < 3) return null;
    const options = shuffle([e.place!, ...others], rng);
    return {
      type: 'single', prompt: `Где произошло событие ${q(qt(e))}?`, options, answer: options.indexOf(e.place!),
      explain: `${formatEventDate(e)}, ${e.place}. ${e.summary}`, entity: e.id, period: e.period,
    };
  },
  // ——— Синхронизация с всемирной историей: что происходило в мире в те же годы ———
  syncWorld({ rng, events }) {
    // Keep approximate world dates available to read, but not as exact chronology anchors.
    const world = kb.events.filter((e) => e.scope === 'world' && !e.circa);
    const pairs = events.filter((e) => e.scope !== 'world' && imp(e) >= 2)
      .map((r) => ({ r, near: world.filter((w) => Math.abs(w.year - r.year) <= 3) })).filter((x) => x.near.length);
    const hit = pick(pairs, rng);
    if (!hit) return null;
    const w = pick(hit.near, rng)!;
    const others = distinctYears(world.filter((x) => Math.abs(x.year - hit.r.year) >= 25), 3, rng, 5);
    if (!others) return null;
    const set = shuffle([w, ...others], rng);
    return {
      type: 'single', prompt: `Какое событие всемирной истории произошло в те же годы, что и ${q(qt(hit.r))}?`, options: set.map(qt), answer: set.indexOf(w),
      explain: `${formatYear(hit.r.year)} — ${hit.r.title}. ${[...set].sort((a, b) => a.year - b.year).map((e) => `${formatYear(e.year)} — ${e.title}`).join('; ')}.`,
      entity: hit.r.id, period: hit.r.period,
    };
  },
  syncReign({ rng, periods }) {
    // Keep approximate world dates available to read, but not as exact chronology anchors.
    const world = kb.events.filter((e) => e.scope === 'world' && !e.circa);
    const reigns = kb.rulers().filter((r) => r.kind === 'head' && r.to - r.from >= 3 && (!periods || r.person.periods.some((x) => periods.includes(x)))
      && world.some((w) => w.year > r.from && w.year < r.to));
    const r = pick(reigns, rng);
    if (!r) return null;
    const w = pick(world.filter((x) => x.year > r.from && x.year < r.to), rng)!;
    const others = distinctYears(world.filter((x) => x.year < r.from - 15 || x.year > r.to + 15), 3, rng, 5);
    if (!others) return null;
    const set = shuffle([w, ...others], rng);
    return {
      type: 'single', prompt: `Какое событие всемирной истории произошло, когда страной правил ${reignName(r)}?`, options: set.map(qt), answer: set.indexOf(w),
      explain: `${reignName(r)} — ${formatYear(r.from)}–${formatYear(r.to)}. ${[...set].sort((a, b) => a.year - b.year).map((e) => `${formatYear(e.year)} — ${e.title}`).join('; ')}.`,
      entity: r.person.id, period: r.person.periods[0],
    };
  },
  syncOrder({ rng, events }) {
    // Keep approximate world dates available to read, but not as exact chronology anchors.
    const world = kb.events.filter((e) => e.scope === 'world' && !e.circa);
    const home = pick(events.filter((e) => e.scope !== 'world' && imp(e) >= 2), rng);
    if (!home) return null;
    // Two events of Russia and two of the world within a few decades: the order is not obvious from the eras.
    const win = (e: EventItem) => Math.abs(e.year - home.year) <= 40;
    const ru = distinctYears(events.filter((e) => e.scope !== 'world' && e.id !== home.id && win(e)), 1, rng, 1);
    const wo = distinctYears(world.filter(win), 2, rng, 3);
    if (!ru || !wo) return null;
    const set = [home, ...ru, ...wo];
    if (new Set(set.map((e) => e.year)).size < 4 || set.some((a) => set.some((b) => a !== b && Math.abs(a.year - b.year) < 2))) return null;
    const sorted = [...set].sort((a, b) => a.year - b.year);
    return {
      type: 'order', prompt: 'Расположите события истории России и всемирной истории в хронологическом порядке', items: sorted.map(qt),
      explain: sorted.map((e) => `${formatYear(e.year)} — ${e.title}${e.scope === 'world' ? ' (всемирная история)' : ''}`).join('; '),
      entity: home.id, period: home.period,
    };
  },
};

/** What each generator trains — logged with the answer, filters «train this skill». */
const SKILL_OF: Record<keyof typeof G, Skill> = {
  yearChoice: 'dates', yearInput: 'dates', earliest: 'dates', order: 'dates', matchYears: 'dates', multiplePeriod: 'dates', errors: 'dates',
  matchPersons: 'persons', whoByHints: 'persons', hints: 'persons', openPerson: 'persons',
  termChoice: 'terms', termText: 'terms',
  cultureCentury: 'culture', cultureAuthor: 'culture', pictureCulture: 'culture', pictureEvent: 'culture', picturePerson: 'persons',
  openCauses: 'analysis', openResults: 'analysis',
  seriesEvent: 'persons', oddPerson: 'persons', oddTerm: 'terms',
  syncWorld: 'dates', syncReign: 'dates', syncOrder: 'dates', placeChoice: 'dates',
  sourceWhich: 'sources', sourceYear: 'sources', sourceAuthor: 'sources', sourceEvent: 'sources', sourceByClues: 'sources',
};

const BY_TYPE: Record<QuestionType, (keyof typeof G)[]> = {
  single: ['yearChoice', 'earliest', 'whoByHints', 'termChoice', 'cultureCentury', 'cultureAuthor', 'pictureCulture', 'pictureEvent', 'picturePerson', 'sourceWhich', 'sourceEvent', 'seriesEvent', 'oddPerson', 'oddTerm', 'syncWorld', 'syncReign', 'placeChoice'],
  multiple: ['multiplePeriod'],
  order: ['order', 'syncOrder'],
  match: ['matchYears', 'matchPersons'],
  year: ['yearInput', 'sourceYear'],
  text: ['termText', 'sourceAuthor'],
  hints: ['hints', 'sourceByClues'],
  errors: ['errors'],
  open: ['openCauses', 'openResults', 'openPerson'],
};

/** Drills: one olympiad format from every generator that makes it (`/quiz/run?src=drill&d=world`). */
export const DRILLS = {
  world: { title: 'Россия и мир', description: 'Что происходило в мире в те же годы и в то же правление', gens: ['syncWorld', 'syncReign', 'syncOrder'] },
  series: { title: 'Ряды', description: 'Что объединяет ряд, кто или что в нём лишнее', gens: ['seriesEvent', 'oddPerson', 'oddTerm'] },
  chrono: { title: 'Хронология', description: 'Порядок событий, что раньше, год по событию', gens: ['order', 'earliest', 'matchYears', 'yearInput', 'syncOrder'] },
  sources: { title: 'Источники', description: 'Документ, автор, год и событие по отрывку', gens: ['sourceWhich', 'sourceYear', 'sourceAuthor', 'sourceEvent', 'sourceByClues'] },
  pictures: { title: 'По изображению', description: 'Памятник, событие и человек по картинке', gens: ['pictureCulture', 'pictureEvent', 'picturePerson'] },
} satisfies Record<string, { title: string; description: string; gens: (keyof typeof G)[] }>;
export type DrillId = keyof typeof DRILLS;

export function generateQuestions(opts: GenOptions): GeneratedQuestion[] {
  const rng = opts.rng ?? Math.random;
  const inPeriods = <T extends { period?: string; periods?: string[] }>(x: T) =>
    !opts.periods?.length || (x.period ? opts.periods.includes(x.period) : x.periods?.some((p) => opts.periods!.includes(p)));
  // World history only through its links to Russia (Ялтинская конференция); the rest serves the «синхронизация» generators.
  const events = kb.events.filter((e) => inPeriods(e) && imp(e) >= (opts.minImportance ?? 1) && (e.scope !== 'world' || kb.neighbors(e.id).length > 0));
  const persons = kb.persons.filter((p) => inPeriods(p) && imp(p) >= (opts.minImportance ?? 1));
  const ctx: Ctx = { rng, events, persons, periods: opts.periods?.length ? opts.periods : undefined };
  const types = opts.types?.length ? opts.types : (Object.keys(BY_TYPE) as QuestionType[]);
  const gens = (opts.gens?.length ? opts.gens.filter((g): g is keyof typeof G => g in G) : types.flatMap((t) => BY_TYPE[t]))
    .filter((g) => !opts.skills?.length || opts.skills.includes(SKILL_OF[g]));
  const out: GeneratedQuestion[] = [];
  const seen = new Set<string>();
  let attempts = 0;
  while (out.length < opts.count && attempts < opts.count * 25) {
    attempts++;
    const name = pick(gens, rng);
    const g = name ? G[name] : undefined;
    const q = g?.(ctx);
    if (!q) continue;
    const key = q.prompt + ('excerpt' in q ? q.excerpt ?? '' : '') + JSON.stringify('options' in q ? q.options : 'items' in q ? q.items : 'pairs' in q ? q.pairs : '');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ ...q, skill: SKILL_OF[name!] });
  }
  return out;
}
