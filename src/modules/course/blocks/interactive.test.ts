import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildChainQuiz,
  buildDebateQuiz,
  buildEssayPuzzle,
  buildEssayTaskChoices,
  buildPitfallQuiz,
  evaluateEssaySelection,
  type ArgumentBlock,
  type ChainBlock,
  type DebateBlock,
  type EssayBuilderBlock,
  type PitfallsBlock,
} from './interactive';

const ARG_BLOCK: ArgumentBlock = {
  type: 'argument',
  task: 'Оценить значение земской реформы 1864 года',
  thesis: 'Земская реформа создала всесословное местное самоуправление, но сохранила имущественный ценз.',
  args: [
    {
      fact: 'Положение о земских учреждениях 1864 г. ввело выборы гласных по трём куриям.',
      analysis: 'Имущественный ценз давал дворянам большинство в уездных собраниях, но крестьяне впервые получили представительство.',
      view: 'Л. Г. Захарова подчёркивала роль земств как школы гражданской самодеятельности.',
      conclusion: 'Реформа соединила модернизацию местного хозяйства с охраной дворянского первенства.',
    },
    {
      fact: 'Земствам передали школы, больницы, дороги и местные сборы.',
      analysis: 'Лишённые политических прав, земства сосредоточились на просвещении и медицине, сформировав «третий элемент».',
      conclusion: 'Даже в узких рамках полномочий земства стали опорой общественной модернизации.',
    },
  ],
  conclusion: 'Земства стали компромиссом между запросом общества и охранительными рамками самодержавия.',
};

const BUILDER_BLOCK: EssayBuilderBlock = {
  type: 'essay-builder',
  task: 'Выяснить причины поражения России в Крымской войне',
  thesis: 'Поражение было обусловлено сочетанием дипломатической изоляции и военно-технического отставания.',
  steps: [
    { role: 'fact', text: 'К 1854 г. Россия столкнулась с коалицией Османской империи, Англии, Франции и Сардинии при враждебном нейтралитете Австрии.' },
    { role: 'analysis', text: 'Просчёт Николая I в оценке позиции Вены вынудил держать крупную армию на западной границе вместо Крыма.' },
    { role: 'conclusion', text: 'Дипломатический провал лишил русскую армию численного перевеса на главном театре войны.' },
  ],
  traps: [
    { text: 'Русские солдаты в Крыму проявили слабость духа и отказались оборонять Севастополь.', why: 'Фактическая ошибка: оборона Севастополя длилась 349 дней и отличалась массовым героизмом.' },
  ],
  conclusion: 'Комплекс внешнеполитических и технологических факторов предопределил исход кампании.',
};

test('buildEssayPuzzle upgrades existing argument blocks with a trap distractor and evaluates ordering', () => {
  const puzzle = buildEssayPuzzle(ARG_BLOCK, 0);
  assert.equal(puzzle.expectedIds.length, 4); // fact + analysis + view + conclusion
  assert.equal(puzzle.trapCount, 1);
  assert.equal(puzzle.cards.length, 5);

  const perfect = evaluateEssaySelection(puzzle, puzzle.expectedIds);
  assert.equal(perfect.ok, true);
  assert.equal(perfect.score, 1);

  const reversed = evaluateEssaySelection(puzzle, [...puzzle.expectedIds].reverse());
  assert.equal(reversed.ok, false);
  assert.equal(reversed.rightSet, true);
  assert.equal(reversed.rightOrder, false);

  const trapId = puzzle.cards.find((c) => c.role === 'trap')!.id;
  const withTrap = evaluateEssaySelection(puzzle, [...puzzle.expectedIds.slice(0, 3), trapId]);
  assert.equal(withTrap.ok, false);
  assert.equal(withTrap.pickedTrap, true);
});

test('buildEssayPuzzle supports explicit essay-builder blocks with custom traps', () => {
  const puzzle = buildEssayPuzzle(BUILDER_BLOCK);
  assert.equal(puzzle.expectedIds.length, 3);
  assert.equal(puzzle.trapCount, 1);
  const trap = puzzle.cards.find((c) => c.role === 'trap')!;
  assert.match(trap.why, /349 дней/);
});

test('buildDebateQuiz creates deterministic anonymous historian matching', () => {
  const block: DebateBlock = {
    type: 'debate',
    question: 'Причины кризиса самодержавия?',
    positions: [
      { who: 'Б. Н. Миронов', work: 'Благосостояние населения', thesis: 'Уровень жизни рос', argument: 'Антропометрия', ref: 'ref1' },
      { who: 'А. М. Анфимов', work: 'Крестьянское хозяйство', thesis: 'Малоземелье углублялось', argument: 'Недоимки', ref: 'ref2' },
    ],
  };
  const q = buildDebateQuiz(block);
  assert.equal(q.historians.length, 2);
  assert.equal(q.items.length, 2);
  assert.deepEqual(q.items.map((x) => x.answerIndex).sort(), [0, 1]);
});

test('buildChainQuiz shuffles steps so order differs from canonical order', () => {
  const block: ChainBlock = {
    type: 'chain',
    steps: [
      { label: 'Шаг 1' },
      { label: 'Шаг 2' },
      { label: 'Шаг 3' },
    ],
  };
  const quiz = buildChainQuiz(block);
  assert.equal(quiz.length, 3);
  assert.equal(quiz.every((s, i) => s.origIndex === i), false);
});

test('buildPitfallQuiz and buildEssayTaskChoices return valid interactive choices', () => {
  const pit: PitfallsBlock = {
    type: 'pitfalls',
    items: [
      { a: 'Земский собор', b: 'Боярская дума', how: 'Земский собор — сословно-представительный орган; Боярская дума — постоянный совет при государе' },
    ],
  };
  const pq = buildPitfallQuiz(pit);
  assert.equal(pq.length, 1);
  assert.ok(pq[0]!.target === 'a' || pq[0]!.target === 'b');

  const choices = buildEssayTaskChoices({
    part: 'Реформы 1860-х годов изменили страну',
    idea: 'Автор говорит о системном сдвиге',
    task: 'Оценить масштабы преобразований 1860-х годов в социальной и правовой сферах',
  });
  assert.equal(choices.length, 3);
  assert.equal(choices.filter((c) => c.neutral).length, 1);
});
