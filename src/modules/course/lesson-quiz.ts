/**
 * Enriches a lesson's final quiz with questions about the historical personalities (`person` entities)
 * studied in that lesson, while avoiding duplicates with the lesson's curated `lesson.quiz`.
 */
import type { LessonItem, PersonItem, Question } from '$lib/core/content/schema';
import type { GeneratedQuestion } from '$lib/core/content/questions';
import { sample, shuffle, type Rng } from '$lib/core/utils/random';

const nameOf = (p: PersonItem) => p.short ?? p.name;

/** Extracts all `p-*` entity IDs referenced by a lesson (`entities`, section texts, and blocks). */
export function lessonPersonIds(lesson: LessonItem): string[] {
  const ids = new Set<string>();
  const scan = (s?: string) => {
    if (!s) return;
    for (const m of s.matchAll(/\[\[(p-[a-z0-9-]+)/g)) ids.add(m[1]!);
  };
  for (const id of lesson.entities) {
    if (id.startsWith('p-')) ids.add(id);
  }
  scan(lesson.question);
  for (const sec of lesson.sections) {
    scan(sec.text);
    for (const id of sec.figures ?? []) {
      if (id.startsWith('p-')) ids.add(id);
    }
    for (const b of sec.blocks ?? []) {
      if (b.type === 'debate') {
        for (const pos of b.positions) if (pos.person?.startsWith('p-')) ids.add(pos.person);
      } else if (b.type === 'pitfalls') {
        for (const it of b.items) { scan(it.a); scan(it.b); scan(it.how); }
      } else if (b.type === 'chain') {
        for (const st of b.steps) { scan(st.label); scan(st.text); }
      }
    }
  }
  return [...ids];
}

/** Redacts the person's own surname/name from a description so the clue doesn't give away the answer. */
export function redactPersonName(text: string, person: PersonItem): string {
  const tokens = new Set<string>();
  for (const raw of [person.name, person.short, ...(person.aliases ?? [])]) {
    if (!raw) continue;
    for (const w of raw.replace(/[«»"().,]/g, ' ').split(/\s+/)) {
      if (w.length >= 4 && !/^[IVXLC]+$/.test(w)) tokens.add(w.slice(0, Math.max(4, w.length - 2)));
    }
  }
  let out = text;
  for (const stem of tokens) {
    const esc = stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(`(^|[^А-Яа-яЁё])${esc}[А-Яа-яЁё]*`, 'gi'), '$1[…]');
  }
  return out.replace(/(\[\…\]\s*){2,}/g, '[…] ').trim();
}

function firstSentence(text: string): string {
  return text.match(/^.+?[.!?](?=\s|$)/)?.[0]?.trim() ?? text.trim();
}

/** Checks whether the person is already explicitly tested in the lesson's curated quiz. */
function isAlreadyTested(person: PersonItem, existingQuiz: readonly Question[]): boolean {
  const names = [person.short, person.name, ...(person.aliases ?? [])]
    .filter((x): x is string => !!x && x.length >= 4)
    .map((x) => x.toLowerCase());
  const hay = existingQuiz
    .map((q) => {
      const parts: string[] = [q.prompt, q.excerpt ?? ''];
      if (q.type === 'single' || q.type === 'multiple') parts.push(...q.options);
      else if (q.type === 'text' || q.type === 'hints') parts.push(...q.answers);
      else if (q.type === 'match') parts.push(...q.pairs.flat());
      return parts.join(' ').toLowerCase();
    })
    .join(' ');
  return names.some((n) => {
    const surname = n.split(/\s+/).at(-1) ?? n;
    return surname.length >= 4 && hay.includes(surname.slice(0, Math.max(4, surname.length - 1)));
  });
}

function pickDistractors(target: PersonItem, allPersons: readonly PersonItem[], rng: Rng): PersonItem[] {
  const targetName = nameOf(target);
  const samePeriod = allPersons.filter(
    (p) => p.id !== target.id && nameOf(p) !== targetName && p.periods.some((per) => target.periods.includes(per)),
  );
  const sameTag = samePeriod.filter((p) => target.tags?.some((t) => p.tags?.includes(t)));
  const pool = [...sameTag, ...samePeriod.filter((p) => !sameTag.includes(p))];
  const chosen: PersonItem[] = [];
  const usedNames = new Set([targetName]);
  for (const cand of shuffle(pool, rng)) {
    const n = nameOf(cand);
    if (usedNames.has(n)) continue;
    usedNames.add(n);
    chosen.push(cand);
    if (chosen.length === 3) break;
  }
  if (chosen.length < 3) {
    for (const cand of shuffle(allPersons, rng)) {
      const n = nameOf(cand);
      if (cand.id === target.id || usedNames.has(n)) continue;
      usedNames.add(n);
      chosen.push(cand);
      if (chosen.length === 3) break;
    }
  }
  return chosen;
}

/**
 * Generates up to `maxCount` (default 3) personality questions for a lesson's quiz:
 *  - 1 match question («Соотнесите деятелей урока и их роль») when >= 3 distinct persons exist;
 *  - 1–2 single-choice questions («О ком из деятелей урока идёт речь?») using hints or redacted summary.
 */
export function buildLessonPersonQuestions(
  lesson: LessonItem,
  allPersons: readonly PersonItem[],
  opts: { maxCount?: number; rng?: Rng } = {},
): GeneratedQuestion[] {
  const { maxCount = 3, rng = Math.random } = opts;
  const byId = new Map(allPersons.map((p) => [p.id, p]));
  const ids = lessonPersonIds(lesson);
  const lessonPersons = ids
    .map((id) => byId.get(id))
    .filter((p): p is PersonItem => !!p);

  if (!lessonPersons.length) return [];

  // Prefer figures not already tested in lesson.quiz, then high-importance figures.
  const fresh = lessonPersons.filter((p) => !isAlreadyTested(p, lesson.quiz));
  const prioritized = [
    ...fresh.sort((a, b) => (b.importance ?? 2) - (a.importance ?? 2)),
    ...lessonPersons.filter((p) => !fresh.includes(p)).sort((a, b) => (b.importance ?? 2) - (a.importance ?? 2)),
  ];

  const out: GeneratedQuestion[] = [];
  const usedSingleIds = new Set<string>();

  // 1. Up to 2 single-choice personality recognition questions.
  const singleCap = Math.min(2, maxCount);
  for (const p of prioritized) {
    if (out.length >= singleCap) break;
    const distractors = pickDistractors(p, allPersons, rng);
    if (distractors.length < 3) continue;
    const rawClue =
      p.hints && p.hints.length >= 2
        ? p.hints.slice(-2).join(' ')
        : `${p.role}. ${firstSentence(p.summary)}`;
    const clue = redactPersonName(rawClue, p);
    if (clue.length < 15) continue;
    const options = shuffle([p, ...distractors], rng);
    out.push({
      type: 'single',
      prompt: 'О ком из исторических деятелей идёт речь?',
      excerpt: clue,
      options: options.map(nameOf),
      answer: options.indexOf(p),
      explain: `${p.name} — ${p.role}. ${p.summary}`,
      entity: p.id,
      period: lesson.period,
      skill: 'persons',
    });
    usedSingleIds.add(p.id);
  }

  // 2. Match question («Деятель ↔ роль») if room remains and >= 3 distinct persons with concise roles exist.
  if (out.length < maxCount) {
    const matchPool = prioritized.filter((p) => p.role.trim().length >= 6 && p.role.trim().length <= 90);
    const preferred = [
      ...matchPool.filter((p) => !usedSingleIds.has(p.id)),
      ...matchPool.filter((p) => usedSingleIds.has(p.id)),
    ];
    const pairs: [string, string][] = [];
    const seenNames = new Set<string>();
    const seenRoles = new Set<string>();
    for (const p of sample(preferred, Math.min(preferred.length, 6), rng)) {
      const n = nameOf(p);
      const r = p.role.trim();
      if (seenNames.has(n) || seenRoles.has(r.toLowerCase())) continue;
      seenNames.add(n);
      seenRoles.add(r.toLowerCase());
      pairs.push([n, r]);
      if (pairs.length === 4) break;
    }
    if (pairs.length >= 3) {
      out.push({
        type: 'match',
        prompt: 'Соотнесите исторических деятелей урока и их роль в истории',
        pairs,
        explain: pairs.map(([a, b]) => `${a} — ${b}`).join('; '),
        period: lesson.period,
        skill: 'persons',
      });
    }
  }

  return out.slice(0, maxCount);
}
