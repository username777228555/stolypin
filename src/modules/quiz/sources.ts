import { kb } from '$lib/core/content/kb.svelte';
import { findDeck } from '$lib/core/content/cards';
import { lessonDates } from '$lib/modules/course/dates';
import { buildLessonPersonQuestions } from '$lib/modules/course/lesson-quiz';
import { quizTitle } from '$lib/core/content/titles';
import { DRILLS, generateQuestions, type DrillId, type GeneratedQuestion } from '$lib/core/content/questions';
import { QUESTION_TYPES, type Question, type QuestionType } from '$lib/core/content/schema';
import { hashString, mulberry32, sample, shuffle } from '$lib/core/utils/random';
import { formatEventDate, todayKey } from '$lib/core/utils/format';
import { QUESTION_TYPE_INFO } from '$lib/components/questions/registry';
import { mistakeRound } from './mistakes';
import { MISTAKE_FOCUS, parseMistakeFocus } from './mistake-round';
import { SKILLS, skillOf, type Skill } from '$lib/core/mastery';
import { organizerPaperTiming, questionSetId, randomVariantSeed, seedFromQuery, variantPlan, type PaperKind, type PaperTiming } from './paper-timing';

export interface QuizSpec {
  title: string;
  ref: string;
  questions: (Question | GeneratedQuestion)[];
  exam: boolean;
  paper?: PaperKind;
  timing?: PaperTiming;
  /** Fixed identity of the previewed/verified question order; not persisted answer content. */
  questionSet?: string;
  fromMistakes?: boolean;
  mistakeQuick?: boolean;
  mistakePracticeAvailable?: boolean;
  /** Period of a pack quiz: answers to its questions count for this period on the «Карта знаний». */
  period?: string;
}

/** Training a skill: generated questions mixed with the packs' own questions of that skill and period (open answers, sources). */
function withPackQuestions(gen: GeneratedQuestion[], count: number, periods: string[] | undefined, skills: Skill[]): (Question | GeneratedQuestion)[] {
  const own = kb.quizzes
    .filter((q) => !periods?.length || (q.period && periods.includes(q.period)))
    .flatMap((q) => q.questions.map((x) => ({ ...x, period: q.period })))
    .filter((x) => { const s = skillOf(x); return !!s && skills.includes(s); });
  const take = Math.min(own.length, Math.max(count - gen.length, Math.round(count / 3)));
  return shuffle([...gen.slice(0, count - take), ...sample(own, take)]);
}

export async function buildQuiz(p: URLSearchParams): Promise<QuizSpec | null> {
  const src = p.get('src') ?? 'daily';
  const count = Math.max(3, Math.min(40, Number(p.get('count')) || 10));
  const exam = p.get('exam') === '1';
  const periods = p.get('periods')?.split(',').filter(Boolean);
  const types = p.get('types')?.split(',').filter((t): t is QuestionType => (QUESTION_TYPES as readonly string[]).includes(t));
  const skills = p.get('skills')?.split(',').filter((t): t is Skill => (SKILLS as readonly string[]).includes(t));

  switch (src) {
    case 'daily': {
      const rng = mulberry32(hashString(`daily-${todayKey()}`));
      return { title: 'Тест дня', ref: `daily:${todayKey()}`, questions: generateQuestions({ count: 10, rng }), exam };
    }
    case 'gen': {
      const names = periods?.map((id) => kb.periodById.get(id)?.short).filter(Boolean);
      return {
        title: names?.length ? `Тест: ${names.join(', ')}` : 'Тест по всем эпохам',
        ref: `gen:${periods?.join(',') ?? 'all'}`,
        questions: skills?.length ? withPackQuestions(generateQuestions({ count, periods, types, skills }), count, periods, skills) : generateQuestions({ count, periods, types }),
        exam,
      };
    }
    case 'lesson': {
      // «Проверка» of a lesson and its reviews: the lesson's quiz, section checks, dates by recall, and key personalities.
      const l = kb.lessons.find((x) => x.id === p.get('id'));
      if (!l) return null;
      const checks = l.sections.flatMap((s) => s.check ?? []);
      // Dates of the lesson are asked by recall (type the year), not recognition.
      const years: GeneratedQuestion[] = sample(lessonDates(l), 4).map((e) => ({
        type: 'year', prompt: `Укажите год${e.endYear && e.endYear !== e.year ? ' начала' : ''}: «${quizTitle(e)}»`, answer: e.year, tolerance: e.circa ? 3 : 0,
        explain: `${formatEventDate(e)}. ${e.summary}`, entity: e.id, period: e.period, skill: 'dates',
      }));
      // Historical personalities studied in the lesson: recognition + matching without duplicating lesson.quiz.
      const persons = buildLessonPersonQuestions(l, kb.persons, { maxCount: 3 });
      return {
        title: l.title,
        ref: `lesson:${l.id}`,
        questions: shuffle([...l.quiz, ...sample(checks, Math.min(3, checks.length)), ...years, ...persons]),
        exam,
        period: l.period,
      };
    }
    case 'drill': {
      const id = p.get('d') ?? '';
      const d = id in DRILLS ? DRILLS[id as DrillId] : null;
      if (!d) return null;
      return { title: d.title, ref: `drill:${id}`, questions: generateQuestions({ count, periods, gens: d.gens }), exam };
    }
    case 'type': {
      const t = (p.get('t') ?? 'single') as QuestionType;
      return { title: QUESTION_TYPE_INFO[t]?.title ?? 'Тренировка', ref: `type:${t}`, questions: generateQuestions({ count, types: [t], periods }), exam };
    }
    case 'pack': {
      const quiz = kb.quizzes.find((q) => q.id === p.get('id'));
      if (!quiz) return null;
      const paper = quiz.pack.startsWith('olymp-') ? 'organizer' : undefined;
      // Do not hand out the live pack's array; normal practice may insert a follow-up question.
      const questions = p.get('shuffle') === '1' ? shuffle(quiz.questions) : [...quiz.questions];
      const questionSet = paper ? questionSetId(questions) : undefined;
      if (paper && p.has('stamp') && p.get('stamp') !== questionSet) return null;
      const timing = paper && exam ? organizerPaperTiming(quiz, kb.packs.find((p) => p.manifest.id === quiz.pack)?.manifest.version) : undefined;
      return { title: quiz.title, ref: `pack:${quiz.id}`, questions, exam, period: quiz.period, paper, timing, questionSet };
    }
    case 'deck': {
      const deck = findDeck(p.get('id') ?? '');
      if (!deck) return null;
      const cards = deck.cards();
      const cut = (s: string) => (s.length > 110 ? s.slice(0, 108) + '…' : s);
      const questions: Question[] = sample(cards, Math.min(count, cards.length)).map((c) => {
        const others = sample(cards.filter((x) => x.id !== c.id && x.back !== c.back), 3).map((x) => cut(x.back));
        const options = shuffle([cut(c.back), ...others]);
        return { type: 'single', prompt: c.front, options, answer: options.indexOf(cut(c.back)), explain: c.backSub ?? c.back };
      });
      return { title: `Тест: ${deck.title}`, ref: `deck:${deck.id}`, questions, exam };
    }
    case 'variant': {
      // «Олимпиадный вариант»: like a real paper — a test part and extended answers, from the packs' own quizzes.
      const seed = seedFromQuery(p.get('seed'));
      if (p.has('stamp') && seed === undefined) return null;
      const plan = variantPlan(kb.quizzes, periods ?? [], seed ?? randomVariantSeed());
      if (!plan.questions.length || (p.has('stamp') && p.get('stamp') !== plan.stamp)) return null;
      const names = periods?.map((id) => kb.periodById.get(id)?.short).filter(Boolean);
      return {
        title: names?.length ? `Олимпиадный вариант: ${names.join(', ')}` : 'Олимпиадный вариант',
        ref: `variant:${periods?.join(',') ?? 'all'}`,
        questions: plan.questions,
        exam: p.get('exam') !== '0',
        paper: 'variant',
        timing: p.get('exam') !== '0' ? plan.timing : undefined,
        questionSet: plan.stamp,
      };
    }
    case 'mistakes': {
      const practice = p.get('practice') === '1';
      const focus = practice ? parseMistakeFocus(p.get('focus')) : undefined;
      const label = MISTAKE_FOCUS.find((x) => x.id === focus)?.label;
      const { questions, canPractice } = await mistakeRound(practice, focus, practice ? Math.min(count, 6) : count);
      return {
        title: practice ? (label ? `Быстрая тренировка: ${label}` : 'Быстрая тренировка ошибок') : 'Работа над ошибками',
        ref: 'mistakes', questions, exam: practice ? false : exam,
        fromMistakes: true, mistakeQuick: practice, mistakePracticeAvailable: canPractice,
      };
    }
    default:
      return null;
  }
}
