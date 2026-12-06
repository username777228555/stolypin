/**
 * Pure interactive builders for lesson blocks («Анти-Википедия»):
 *  - Interactive essay-argument assembly puzzle (upgrades EVERY existing `argument` block AND
 *    supports explicit `essay-builder` blocks with olympiad trap distractors)
 *  - Interactive historian-matching («Суд историков») for EVERY `debate` block
 *  - Interactive causal-chain ordering («Восстанови цепочку») for `chain` blocks
 *  - Interactive confusable-pair quick-check («Проверь себя») for `pitfalls` blocks
 *  - Interactive neutral-task identification for `essay` quote blocks
 *
 * All shuffling uses deterministic seeded PRNGs (`hashString` + `mulberry32`) so puzzles are
 * stable across renders and 100% unit-testable.
 */
import type { LessonBlock } from '$lib/core/content/schema';
import { pluralN, WORDS } from '$lib/core/utils/format';
import { hashString, mulberry32, shuffle } from '$lib/core/utils/random';

export type ArgumentBlock = Extract<LessonBlock, { type: 'argument' }>;
export type EssayBuilderBlock = Extract<LessonBlock, { type: 'essay-builder' }>;
export type DebateBlock = Extract<LessonBlock, { type: 'debate' }>;
export type ChainBlock = Extract<LessonBlock, { type: 'chain' }>;
export type PitfallsBlock = Extract<LessonBlock, { type: 'pitfalls' }>;
export type EssayQuoteBlock = Extract<LessonBlock, { type: 'essay' }>;

export type EssayCardRole = 'fact' | 'analysis' | 'view' | 'conclusion' | 'trap';

export interface EssayPuzzleCard {
  id: string;
  role: EssayCardRole;
  text: string;
  /** Expected position in the clean argument chain (0..N-1), or null for trap distractors. */
  order: number | null;
  /** Explanation shown when the student picks a trap or finishes checking. */
  why: string;
}

export interface EssayPuzzle {
  task: string;
  thesis: string;
  conclusion: string;
  /** Expected sequence of valid step roles/cards (excluding traps). */
  expectedIds: string[];
  /** Shuffled deck of valid steps + trap distractors. */
  cards: EssayPuzzleCard[];
  trapCount: number;
}

export const ESSAY_ROLE_LABEL: Record<EssayCardRole, string> = {
  fact: 'Факт',
  analysis: 'Анализ',
  view: 'Точка зрения',
  conclusion: 'Вывод',
  trap: 'Ловушка ВсОШ',
};

const AUTO_TRAPS: readonly { text: string; why: string }[] = [
  {
    text: 'Достаточно перечислить основные даты и имена эпохи без объяснения, как именно они связаны с поставленной задачей.',
    why: 'Ловушка «пересказ без анализа»: жюри ВсОШ снимает баллы по критерию аргументации, если факты не объясняют, как они доказывают тезис.',
  },
  {
    text: 'Это событие было однозначно прогрессивным и положительным для всех слоёв населения без каких-либо противоречий.',
    why: 'Ловушка «оценочный штамп»: вместо исторического анализа дана голая оценка без учёта разных социальных групп и последствий.',
  },
  {
    text: 'Как известно из общих соображений, история всегда развивается по заранее заданному плану, поэтому итог был неизбежен.',
    why: 'Ловушка «общая фраза вместо факта»: абстрактные рассуждения без конкретного исторического материала не засчитываются как аргумент.',
  },
];

/**
 * Builds an interactive essay-argument assembly puzzle from either an explicit `essay-builder`
 * block or any existing `argument` block (using its first argument chain + a deterministic trap).
 */
export function buildEssayPuzzle(block: ArgumentBlock | EssayBuilderBlock, argIndex = 0): EssayPuzzle {
  const rng = mulberry32(hashString(`${block.task}|${block.thesis}|${argIndex}`));
  const validCards: EssayPuzzleCard[] = [];
  const trapCards: EssayPuzzleCard[] = [];

  if (block.type === 'essay-builder') {
    block.steps.forEach((s, i) => {
      validCards.push({
        id: `s-${i}`,
        role: s.role,
        text: s.text,
        order: i,
        why: `Шаг ${i + 1}: ${ESSAY_ROLE_LABEL[s.role]} — необходимый элемент связки «факт → анализ → вывод».`,
      });
    });
    block.traps.forEach((t, i) => {
      trapCards.push({
        id: `t-${i}`,
        role: 'trap',
        text: t.text,
        order: null,
        why: t.why,
      });
    });
  } else {
    const a = block.args[Math.min(argIndex, block.args.length - 1)] ?? block.args[0]!;
    let idx = 0;
    validCards.push({
      id: `s-${idx}`,
      role: 'fact',
      text: a.fact,
      order: idx++,
      why: 'Шаг 1 (Факт): конкретное историческое событие, мера или явление — опора аргумента.',
    });
    validCards.push({
      id: `s-${idx}`,
      role: 'analysis',
      text: a.analysis,
      order: idx++,
      why: 'Шаг 2 (Анализ): раскрывает механизм, причинно-следственную связь и отвечает на вопрос «почему и как».',
    });
    if (a.view) {
      validCards.push({
        id: `s-${idx}`,
        role: 'view',
        text: a.view,
        order: idx++,
        why: 'Шаг 3 (Точка зрения): опора на историографию усиливает аргумент и даёт баллы за позиции историков.',
      });
    }
    validCards.push({
      id: `s-${idx}`,
      role: 'conclusion',
      text: a.conclusion,
      order: idx++,
      why: `Шаг ${idx} (Вывод): возвращает рассуждение к тезису и закрывает задачу.`,
    });

    const trap = AUTO_TRAPS[Math.floor(rng() * AUTO_TRAPS.length)] ?? AUTO_TRAPS[0]!;
    trapCards.push({
      id: 't-0',
      role: 'trap',
      text: trap.text,
      order: null,
      why: trap.why,
    });
  }

  return {
    task: block.task,
    thesis: block.thesis,
    conclusion: block.conclusion,
    expectedIds: validCards.map((c) => c.id),
    cards: shuffle([...validCards, ...trapCards], rng),
    trapCount: trapCards.length,
  };
}

export interface EssayPuzzleEvaluation {
  ok: boolean;
  /** True if at least one selected card is a WSOSh trap. */
  pickedTrap: boolean;
  /** True if all valid cards were selected (and no traps), even if order needs adjustment. */
  rightSet: boolean;
  /** True if selected order strictly matches expectedIds. */
  rightOrder: boolean;
  score: number; // 0..1
  feedback: string;
}

export function evaluateEssaySelection(puzzle: EssayPuzzle, selectedIds: readonly string[]): EssayPuzzleEvaluation {
  const byId = new Map(puzzle.cards.map((c) => [c.id, c]));
  const pickedTraps = selectedIds.filter((id) => byId.get(id)?.role === 'trap');
  const expectedSet = new Set(puzzle.expectedIds);
  const validPicked = selectedIds.filter((id) => expectedSet.has(id));
  const missing = puzzle.expectedIds.length - validPicked.length;

  const pickedTrap = pickedTraps.length > 0;
  const rightSet = !pickedTrap && missing === 0 && selectedIds.length === puzzle.expectedIds.length;
  const rightOrder =
    rightSet && selectedIds.every((id, i) => id === puzzle.expectedIds[i]);

  if (rightOrder) {
    return {
      ok: true,
      pickedTrap: false,
      rightSet: true,
      rightOrder: true,
      score: 1,
      feedback: 'Безупречно! Логика «Факт → Анализ → Вывод» собрана без лишних штампов и ловушек.',
    };
  }

  if (pickedTrap) {
    const firstTrap = byId.get(pickedTraps[0]!);
    return {
      ok: false,
      pickedTrap: true,
      rightSet: false,
      rightOrder: false,
      score: 0.25,
      feedback: firstTrap?.why ?? 'В цепочку попала олимпиадная ловушка — уберите её.',
    };
  }

  if (rightSet && !rightOrder) {
    return {
      ok: false,
      pickedTrap: false,
      rightSet: true,
      rightOrder: false,
      score: 0.7,
      feedback: 'Все верные карточки найдены и ловушка отсеяна! Осталось выстроить их по логике: сначала Факт, затем Анализ, в конце Вывод.',
    };
  }

  return {
    ok: false,
    pickedTrap: false,
    rightSet: false,
    rightOrder: false,
    score: validPicked.length / Math.max(1, puzzle.expectedIds.length) * 0.5,
    feedback: `Нужно выбрать ещё: ${pluralN(missing, WORDS.card)} аргумента. Соберите полную цепочку от факта до вывода.`,
  };
}

/** Interactive historian-matching («Суд историков») built automatically from any `debate` block. */
export interface DebateQuizItem {
  index: number;
  thesis: string;
  argument: string;
  answerIndex: number;
}

export interface DebateQuiz {
  /** Historians in fixed order to choose from. */
  historians: { index: number; who: string; work: string; year?: number }[];
  /** Shuffled anonymous theses to match against historians. */
  items: DebateQuizItem[];
}

export function buildDebateQuiz(block: DebateBlock): DebateQuiz {
  const rng = mulberry32(hashString(block.question + block.positions.map((p) => p.who).join('|')));
  const historians = block.positions.map((p, index) => ({
    index,
    who: p.who,
    work: p.work,
    year: p.year,
  }));
  const items = shuffle(
    block.positions.map((p, index) => ({
      index,
      thesis: p.thesis,
      argument: p.argument,
      answerIndex: index,
    })),
    rng,
  );
  return { historians, items };
}

/** Interactive causal-chain step-ordering puzzle built from any `chain` block. */
export interface ChainQuizStep {
  origIndex: number;
  label: string;
  text?: string;
}

export function buildChainQuiz(block: ChainBlock): ChainQuizStep[] {
  const rng = mulberry32(hashString((block.title ?? '') + block.steps.map((s) => s.label).join('|')));
  const indexed = block.steps.map((s, origIndex) => ({ origIndex, label: s.label, text: s.text }));
  const shuffled = shuffle(indexed, rng);
  // Guarantee shuffled order differs from original when length >= 2.
  if (shuffled.length >= 2 && shuffled.every((s, i) => s.origIndex === i)) {
    [shuffled[0], shuffled[1]] = [shuffled[1]!, shuffled[0]!];
  }
  return shuffled;
}

/** Interactive A-vs-B sorting mini-quiz built from any `pitfalls` («Не путать») block. */
export interface PitfallQuizItem {
  index: number;
  clue: string;
  target: 'a' | 'b';
  a: string;
  b: string;
  how: string;
}

/**
 * Extracts a short distinguishing quiz item for each pair in a `pitfalls` block.
 * Splits `how` around common Russian contrast markers («;», « — а », «, а ») when possible;
 * otherwise asks which pair matches the distinction rule directly.
 */
export function buildPitfallQuiz(block: PitfallsBlock): PitfallQuizItem[] {
  const rng = mulberry32(hashString(block.items.map((x) => `${x.a}|${x.b}`).join(';')));
  return block.items.map((item, index) => {
    const cleanA = item.a.replace(/\[\[[^\]|]+\|([^\]]+)\]\]/g, '$1').replace(/\*\*/g, '').trim();
    const cleanB = item.b.replace(/\[\[[^\]|]+\|([^\]]+)\]\]/g, '$1').replace(/\*\*/g, '').trim();
    const parts = item.how.split(/;\s+|\.\s+(?=[А-ЯЁ])/).map((s) => s.trim()).filter(Boolean);
    const pickB = rng() >= 0.5;
    if (parts.length >= 2) {
      const chosen = pickB ? parts[1]! : parts[0]!;
      const masked = maskPairNames(chosen, cleanA, cleanB);
      if (masked.length >= 16) {
        return { index, clue: masked, target: pickB ? 'b' : 'a', a: item.a, b: item.b, how: item.how };
      }
    }
    return {
      index,
      clue: maskPairNames(item.how, cleanA, cleanB),
      target: 'a',
      a: item.a,
      b: item.b,
      how: item.how,
    };
  });
}

function maskPairNames(text: string, a: string, b: string): string {
  let out = text;
  for (const name of [a, b]) {
    const stem = name.replace(/\([^)]*\)/g, '').trim();
    if (stem.length >= 4) {
      const esc = stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      out = out.replace(new RegExp(esc, 'gi'), '«…»');
    }
  }
  return out;
}

/** Interactive neutral-task identification for `essay` quote blocks. */
export interface EssayQuoteChoice {
  text: string;
  neutral: boolean;
  why: string;
}

export function buildEssayTaskChoices(part: EssayQuoteBlock['parts'][number]): EssayQuoteChoice[] {
  const rng = mulberry32(hashString(part.part + part.task));
  const biasedTrap: EssayQuoteChoice = {
    text: `Доказать, что автор абсолютно прав в мысли: «${part.part.slice(0, 65)}${part.part.length > 65 ? '…' : ''}»`,
    neutral: false,
    why: 'На ВсОШ задача эссе должна быть нейтральной (выяснить, определить, оценить), а не заранее соглашаться с автором.',
  };
  const vagueTrap: EssayQuoteChoice = {
    text: 'Рассказать об основных событиях этой эпохи в хронологическом порядке',
    neutral: false,
    why: 'Слишком общая формулировка: задача должна прямо вытекать из конкретного смыслового блока цитаты.',
  };
  const right: EssayQuoteChoice = {
    text: part.task,
    neutral: true,
    why: 'Верно: формулировка начинается с исследовательского глагола, привязана к цитате и не навязывает готовой оценки.',
  };
  return shuffle([right, biasedTrap, vagueTrap], rng);
}
