/**
 * Content contract of СТОЛЫПИНЪ.
 *
 * Every content pack (content/packs/<id>/) is a pack.json manifest plus any number of
 * JSON "fragments". A fragment may contain any subset of the collections below.
 * The same schemas are used by the app loader and by `pnpm content:check`.
 * Human-readable reference: docs/content-format.md.
 */
import { z } from 'zod';

export const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Id prefix per entity kind: ids are globally unique across kinds and packs. */
export const ID_PREFIX = {
  event: 'e-',
  person: 'p-',
  culture: 'c-',
  term: 't-',
  source: 's-',
  deck: 'd-',
  quiz: 'q-',
  map: 'm-',
  lesson: 'l-',
} as const;
export type EntityKind = keyof typeof ID_PREFIX;

const Id = z.string().regex(ID_RE, 'id: латиница в нижнем регистре, цифры и дефисы (kebab-case)');
const prefixed = (kind: EntityKind) =>
  Id.refine((v) => v.startsWith(ID_PREFIX[kind]), `id должен начинаться с «${ID_PREFIX[kind]}»`);
const Text = z.string().trim().min(1, 'пустая строка');
const OptText = z.string().trim().min(1).optional();
const Year = z.number().int('год — целое число').min(-3000).max(2100);
const Month = z.number().int().min(1).max(12);
const Day = z.number().int().min(1).max(31);
/** Month and day «MM-DD» (до 1918 года — по старому стилю, как у событий). */
const MonthDay = z.string().regex(/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, 'дата в формате «ММ-ДД», например «11-10»');
/** Relative path inside the pack folder (e.g. "images/petr-i.webp") or an https URL. */
const Asset = z.string().trim().min(1);

/**
 * Who made a picture and when: shown under images in the gallery, on entity pages and in «Картина дня».
 * Filled automatically by scripts/media/wiki_images.py from Wikimedia Commons metadata.
 */
export const ImageInfoSchema = z.strictObject({
  /** Название произведения: «Утро стрелецкой казни». */
  title: OptText,
  /** Автор: «Василий Иванович Суриков», «Неизвестный автор». */
  author: OptText,
  /** Дата создания как в источнике: «1881», «1870–1873», «XVI век». */
  date: OptText,
  /** Краткое описание изображения. */
  about: OptText,
  /** Лицензия: «Public domain», «CC BY-SA 4.0». */
  license: OptText,
  /** Страница файла (Wikimedia Commons и т. п.). */
  source: OptText,
});
export type ImageInfo = z.infer<typeof ImageInfoSchema>;

export const CONFIDENCE = ['high', 'medium', 'low'] as const;
const Confidence = z.enum(CONFIDENCE);
const Importance = z.union([z.literal(1), z.literal(2), z.literal(3)]);
const Refs = z.array(Text);

export const EVENT_TAGS = [
  'politics', 'war', 'reform', 'economy', 'society', 'church', 'culture',
  'foreign', 'uprising', 'law', 'science', 'dynasty', 'territory',
] as const;
export const PERSON_TAGS = [
  'ruler', 'statesman', 'military', 'church', 'culture', 'science', 'revolutionary',
  'reformer', 'writer', 'artist', 'historian', 'diplomat', 'rebel', 'explorer', 'entrepreneur',
] as const;
export const CULTURE_KINDS = [
  'architecture', 'icon', 'painting', 'literature', 'chronicle', 'sculpture', 'music',
  'theatre', 'cinema', 'science', 'applied', 'document',
] as const;
export const SOURCE_KINDS = [
  'chronicle', 'law', 'letter', 'memoir', 'decree', 'treaty', 'speech', 'literature', 'document', 'press',
] as const;
/**
 * Directed: cause (from привело к to), part-of (from — часть to), participant/leader (person → event),
 * author (person → culture/source/event), successor (from наследовал to), parent (from — родитель to),
 * influence (from повлиял на to). Symmetric: spouse, ally, opponent, related.
 */
export const LINK_TYPES = [
  'cause', 'part-of', 'participant', 'leader', 'author', 'successor', 'parent',
  'spouse', 'ally', 'opponent', 'influence', 'related',
] as const;
export const SYMMETRIC_LINKS: ReadonlySet<string> = new Set(['spouse', 'ally', 'opponent', 'related']);
/**
 * Kind of a post in `person.reigns`. Only `head` (глава Русского государства), `regent` and `council`
 * (коллективное правление: Семибоярщина, Совет всея земли) get onto the rulers ladder and the timeline; the
 * «При ком?» game asks about `head` only. The rest are shown on the person's page only.
 * When omitted, the kind is inferred from the title (see `core/content/rulers.ts`).
 */
export const REIGN_KINDS = ['head', 'regent', 'council', 'appanage', 'office', 'church', 'foreign'] as const;
export type ReignKind = (typeof REIGN_KINDS)[number];

/**
 * A post held by a person. `fromDate`/`toDate` («ММ-ДД») pin the exact day inside the first and the last year,
 * so in a transition year (1982: Брежнев → Андропов) the timeline and games know who ruled on the day of an
 * event. `label` replaces the person's name on the rulers ladder and the timeline for collective rule
 * (`kind: council`): «Семибоярщина», «Совет всея земли».
 */
export const ReignSchema = z.strictObject({
  title: Text,
  from: Year,
  to: Year,
  fromDate: MonthDay.optional(),
  toDate: MonthDay.optional(),
  kind: z.enum(REIGN_KINDS).optional(),
  label: OptText,
});
export type ReignItem = z.infer<typeof ReignSchema>;

export const PeriodSchema = z.strictObject({
  id: Id,
  title: Text,
  short: Text,
  range: Text,
  from: Year,
  to: Year,
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  description: Text,
  cover: Asset.optional(),
  coverCredit: OptText,
  coverInfo: ImageInfoSchema.optional(),
});
export const PeriodsFileSchema = z.strictObject({
  $schema: z.string().optional(),
  periods: z.array(PeriodSchema).min(1),
});

export const EventSchema = z.strictObject({
  id: prefixed('event'),
  title: Text,
  /**
   * How to name the event in date questions when the title gives the date away and stays ambiguous without it:
   * «Президентские выборы 1996 года» → «Президентские выборы, на которых Б. Н. Ельцин победил Г. А. Зюганова».
   * Usually not needed: dates are cut from titles automatically (see `core/content/titles.ts`).
   */
  quizTitle: OptText,
  year: Year,
  month: Month.optional(),
  day: Day.optional(),
  endYear: Year.optional(),
  endMonth: Month.optional(),
  endDay: Day.optional(),
  circa: z.boolean().optional(),
  period: Id,
  scope: z.enum(['russia', 'world']).optional(),
  tags: z.array(z.enum(EVENT_TAGS)).optional(),
  importance: Importance.optional(),
  summary: Text,
  details: OptText,
  place: OptText,
  persons: z.array(Id).optional(),
  image: Asset.optional(),
  imageInfo: ImageInfoSchema.optional(),
  /** false — the picture gives the answer away (title page, caption, poster): not used in picture quizzes. */
  imageQuiz: z.boolean().optional(),
  confidence: Confidence.optional(),
  /** Название статьи русской Википедии (для scripts/media/wiki_images.py; в приложении не показывается). */
  wiki: OptText,
  refs: Refs.optional(),
});

export const PersonSchema = z.strictObject({
  id: prefixed('person'),
  name: Text,
  short: OptText,
  aliases: z.array(Text).optional(),
  born: Year.nullable().optional(),
  died: Year.nullable().optional(),
  circa: z.boolean().optional(),
  periods: z.array(Id).min(1),
  role: Text,
  reigns: z.array(ReignSchema).optional(),
  tags: z.array(z.enum(PERSON_TAGS)).optional(),
  importance: Importance.optional(),
  summary: Text,
  details: OptText,
  hints: z.array(Text).optional(),
  image: Asset.optional(),
  imageInfo: ImageInfoSchema.optional(),
  /** false — not a portrait, or the picture names the person (stamp, document, signed miniature): not asked «Кто изображён?». */
  imageQuiz: z.boolean().optional(),
  confidence: Confidence.optional(),
  /** Название статьи русской Википедии (для scripts/media/wiki_images.py; в приложении не показывается). */
  wiki: OptText,
  refs: Refs.optional(),
});

export const CultureSchema = z.strictObject({
  id: prefixed('culture'),
  title: Text,
  kind: z.enum(CULTURE_KINDS),
  period: Id,
  year: Year,
  endYear: Year.optional(),
  circa: z.boolean().optional(),
  authors: z.array(Id).optional(),
  authorName: OptText,
  place: OptText,
  summary: Text,
  features: z.array(Text).optional(),
  hints: z.array(Text).optional(),
  importance: Importance.optional(),
  image: Asset.optional(),
  imageInfo: ImageInfoSchema.optional(),
  /** false — the picture gives the answer away (title page, caption, portrait of the author): not used in picture quizzes. */
  imageQuiz: z.boolean().optional(),
  confidence: Confidence.optional(),
  /** Название статьи русской Википедии (для scripts/media/wiki_images.py; в приложении не показывается). */
  wiki: OptText,
  refs: Refs.optional(),
});

export const TermSchema = z.strictObject({
  id: prefixed('term'),
  term: Text,
  definition: Text,
  periods: z.array(Id).optional(),
  aliases: z.array(Text).optional(),
  related: z.array(Id).optional(),
  importance: Importance.optional(),
  confidence: Confidence.optional(),
  refs: Refs.optional(),
});

export const LinkSchema = z.strictObject({
  from: Id,
  to: Id,
  type: z.enum(LINK_TYPES),
  label: OptText,
  confidence: Confidence.optional(),
});

export const SourceSchema = z.strictObject({
  id: prefixed('source'),
  title: Text,
  kind: z.enum(SOURCE_KINDS).optional(),
  period: Id,
  year: Year.optional(),
  circa: z.boolean().optional(),
  author: Id.optional(),
  authorName: OptText,
  excerpt: Text,
  clues: z.array(Text).optional(),
  note: OptText,
  confidence: Confidence.optional(),
  refs: Refs.optional(),
});

export const CardSchema = z.strictObject({
  id: Id,
  front: Text,
  back: Text,
  hint: OptText,
  image: Asset.optional(),
  tags: z.array(Text).optional(),
  /** Knowledge-base entry the card is about: the card links to its article (set by the Quizlet import). */
  entity: Id.optional(),
});
export const DeckSchema = z.strictObject({
  id: prefixed('deck'),
  title: Text,
  description: OptText,
  period: Id.optional(),
  cards: z.array(CardSchema).min(1),
});

const qBase = {
  id: Id.optional(),
  prompt: Text,
  excerpt: OptText,
  image: Asset.optional(),
  /** Id of a base card (event, person, work of culture): its picture is shown with the question. */
  figure: Id.optional(),
  explain: OptText,
  points: z.number().int().positive().optional(),
};
const QSingle = z.strictObject({ type: z.literal('single'), ...qBase, options: z.array(Text).min(2).max(8), answer: z.number().int().min(0) });
const QMultiple = z.strictObject({ type: z.literal('multiple'), ...qBase, options: z.array(Text).min(3).max(10), answers: z.array(z.number().int().min(0)).min(1) });
const QOrder = z.strictObject({ type: z.literal('order'), ...qBase, items: z.array(Text).min(3).max(8) });
const QMatch = z.strictObject({ type: z.literal('match'), ...qBase, pairs: z.array(z.tuple([Text, Text])).min(2).max(8) });
const QYear = z.strictObject({ type: z.literal('year'), ...qBase, answer: Year, tolerance: z.number().int().min(0).max(100).optional() });
const QText = z.strictObject({ type: z.literal('text'), ...qBase, answers: z.array(Text).min(1) });
const QHints = z.strictObject({ type: z.literal('hints'), ...qBase, hints: z.array(Text).min(2).max(8), answers: z.array(Text).min(1) });
const QErrors = z.strictObject({
  type: z.literal('errors'),
  ...qBase,
  segments: z.array(z.strictObject({ text: Text, wrong: z.boolean().optional(), fix: OptText })).min(3),
});
/** Развёрнутый ответ: the student writes, then compares with `answer` and ticks the `criteria` they covered (self-check). */
const QOpen = z.strictObject({ type: z.literal('open'), ...qBase, answer: Text, criteria: z.array(Text).min(1).max(12) });
export const QuestionSchema = z.discriminatedUnion('type', [QSingle, QMultiple, QOrder, QMatch, QYear, QText, QHints, QErrors, QOpen]);
export const QUESTION_TYPES = ['single', 'multiple', 'order', 'match', 'year', 'text', 'hints', 'errors', 'open'] as const;

export const QuizSchema = z.strictObject({
  id: prefixed('quiz'),
  title: Text,
  description: OptText,
  period: Id.optional(),
  level: z.enum(['school', 'region', 'final']).optional(),
  questions: z.array(QuestionSchema).min(1),
});

/** A historical map image with named points (e.g. "find on the map" drills). */
export const MapSchema = z.strictObject({
  id: prefixed('map'),
  title: Text,
  period: Id.optional(),
  image: Asset,
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  description: OptText,
  credit: OptText,
  points: z.array(z.strictObject({
    id: Id,
    label: Text,
    x: z.number().min(0),
    y: z.number().min(0),
    entity: Id.optional(),
    note: OptText,
  })).default([]),
});

/**
 * Kinds of written sources by why they were made (the source-study classification olympiad projects ask for):
 * a law sets norms for all, an act sets relations between parties, office papers serve a system, records control
 * decisions already taken, statistics prepares new ones… Labels and purposes — modules/course/blocks/genres.ts.
 */
export const SOURCE_GENRES = [
  'chronicle', 'law', 'act', 'office', 'records', 'statistics', 'publicism', 'periodical', 'personal', 'literature', 'historiography',
] as const;

/** A position of a historian or contemporary in a dispute: who, in which work, the thesis and what it rests on. */
const PositionSchema = z.strictObject({
  /** «В. О. Ключевский» — initials and surname, as an essay must name them. */
  who: Text,
  person: Id.optional(),
  /** The work the position comes from: «Курс русской истории». No work — no position. */
  work: Text,
  year: z.number().int().optional(),
  /** The historian's idea, retold (essays retell, they do not quote). */
  thesis: Text,
  /** The facts the historian proves it with. */
  argument: Text,
  /** Where the position was checked: an article or book with page or URL. Not shown to the student. */
  ref: Text,
});

/**
 * Blocks inside a lesson section, besides its text: tables, documents, disputes, schemes… They stand after the
 * section text, or after paragraph `at` (from 1). Text fields take `**bold**` and `[[id|links]]`.
 */
const at = z.number().int().min(1).optional();
export const LessonBlockSchema = z.discriminatedUnion('type', [
  /** A comparison table: rows of the same features side by side. */
  z.strictObject({ type: z.literal('table'), at, title: OptText, head: z.array(Text).min(2).max(5), rows: z.array(z.array(Text)).min(1).max(16), note: OptText }),
  /**
   * A document worked like an olympiad «project»: its kind by purpose, the moment it was written in, who wrote it,
   * when, why and for whom, the words that betray its time, and questions with answers to check oneself.
   */
  z.strictObject({
    type: z.literal('document'), at,
    source: Id.optional(),
    title: Text,
    genre: z.enum(SOURCE_GENRES),
    author: OptText,
    date: OptText,
    excerpt: Text,
    /** Характеристика момента: what had happened by the time it was written and bears on it. */
    moment: OptText,
    /** Характеристика источника: purpose, addressee, published or not, the author's stance; formulary for acts. */
    about: OptText,
    /** «По каким словам узнать»: phrases that date or attribute it. */
    clues: z.array(Text).max(5).optional(),
    questions: z.array(z.strictObject({ q: Text, a: Text })).max(4).optional(),
  }),
  /** A dispute: a question and 2–4 positions with works; `note` — what the dispute is really about. */
  z.strictObject({ type: z.literal('debate'), at, question: Text, positions: z.array(PositionSchema).min(2).max(4), note: OptText }),
  /** Causes and consequences as a chain of steps. */
  z.strictObject({ type: z.literal('chain'), at, title: OptText, steps: z.array(z.strictObject({ label: Text, text: OptText })).min(2).max(8) }),
  /** «Не путать»: pairs that olympiad answers confuse, and how to tell them apart. */
  z.strictObject({ type: z.literal('pitfalls'), at, items: z.array(z.strictObject({ a: Text, b: Text, how: Text })).min(1).max(5) }),
  /** Numbers that prove something, with the conclusion and where they come from. */
  z.strictObject({ type: z.literal('numbers'), at, title: OptText, items: z.array(z.strictObject({ value: Text, label: Text })).min(2).max(6), conclusion: Text, ref: Text }),
  /**
   * A model of an essay task: «задача = тезис + аргументы + вывод», each argument «факт → анализ → вывод», a historian's
   * view woven in where it strengthens the argument.
   */
  z.strictObject({
    type: z.literal('argument'), at,
    task: Text,
    thesis: Text,
    args: z.array(z.strictObject({ fact: Text, analysis: Text, view: OptText, conclusion: Text })).min(2).max(3),
    conclusion: Text,
  }),
  /** A quote of a historian taken apart for an essay: meaning blocks → the author's idea → a neutral task; the problem. */
  z.strictObject({
    type: z.literal('essay'), at,
    quote: Text,
    who: Text,
    work: OptText,
    parts: z.array(z.strictObject({ part: Text, idea: Text, task: Text })).min(3).max(5),
    problem: Text,
  }),
  /** Interactive institutional scheme «Было → Стало»: stages of a reform or state system with clickable nodes. */
  z.strictObject({
    type: z.literal('system'), at,
    title: Text,
    stages: z.array(z.strictObject({
      label: Text,
      period: OptText,
      summary: Text,
      nodes: z.array(z.strictObject({ title: Text, role: Text, weak: OptText })).min(2).max(6),
    })).min(2).max(4),
    note: OptText,
  }),
  /** «Два свидетеля»: two contrasting primary-source excerpts on the same event to train source criticism. */
  z.strictObject({
    type: z.literal('source-compare'), at,
    /** Optional in-lesson draft and an unscored self-check; legacy comparisons stay unchanged. */
    practice: z.literal(true).optional(),
    title: Text,
    question: Text,
    sources: z.array(z.strictObject({
      label: Text,
      author: OptText,
      date: OptText,
      excerpt: Text,
    })).length(2),
    facts: Text,
    bias: Text,
  }),
  /** Explicit interactive essay-argument constructor with olympiad trap distractors. */
  z.strictObject({
    type: z.literal('essay-builder'), at,
    task: Text,
    thesis: Text,
    steps: z.array(z.strictObject({
      role: z.enum(['fact', 'analysis', 'view', 'conclusion']),
      text: Text,
    })).min(3).max(5),
    traps: z.array(z.strictObject({ text: Text, why: Text })).min(1).max(3),
    conclusion: Text,
  }),
  /** Embedded interactive historical map (`MapCanvas`) with click-to-inspect pins and a quick inline locate drill. */
  z.strictObject({
    type: z.literal('map'), at,
    mapId: Id,
    title: OptText,
    task: OptText,
  }),
  /** Offline historical dilemma («Развилка до спойлера»): student picks a course of action before seeing how it unfolded. */
  z.strictObject({
    type: z.literal('decision'), at,
    title: OptText,
    role: OptText,
    setup: Text,
    options: z.array(z.strictObject({
      label: Text,
      consequence: Text,
      historical: z.boolean().optional(),
    })).min(2).max(4),
    truth: Text,
  }),
]);
export type LessonBlock = z.infer<typeof LessonBlockSchema>;

export const COURSE_TRACKS = ['core', 'culture', 'special'] as const;
export type CourseTrack = (typeof COURSE_TRACKS)[number];

/**
 * A lesson of the «Курс»: one topic told as a coherent text, with retrieval checks between its parts
 * (modules/course). In `text`, `[[id]]` / `[[id|подпись]]` link to the knowledge base; the lesson's
 * `entities` are what it teaches — they come back in the lesson reviews.
 */
export const LessonSchema = z.strictObject({
  id: prefixed('lesson'),
  title: Text,
  period: Id,
  /** Course branch: core (main political/institutional/economic/military history), culture (art/music/literature/science), special (auxiliary disciplines, awards, cities, dates). */
  track: z.enum(COURSE_TRACKS).optional(),
  /** Position in the period's course, from 1. */
  order: z.number().int().min(1),
  minutes: z.number().int().min(1).max(40).optional(),
  /** «После урока вы сможете…» */
  goals: z.array(Text).min(1).max(5),
  /** The lesson's central question — a problem the whole lesson answers, as an essay would. */
  question: OptText,
  /** Questions before reading: a guess primes attention, the answer is not scored. */
  warmup: z.array(QuestionSchema).max(3).optional(),
  /**
   * Parts of the lesson. The screen puts in the text the pictures of the works, events and people linked in it,
   * after the paragraph that first names them (course/text.ts `lessonFigures`); `figures` replaces that choice
   * with given ids, and `[]` shows none.
   */
  sections: z.array(z.strictObject({
    title: Text,
    text: Text,
    blocks: z.array(LessonBlockSchema).max(6).optional(),
    check: z.array(QuestionSchema).max(2).optional(),
    figures: z.array(Id).max(8).optional(),
  })).min(2).max(8),
  /** Points of view of historians on the topic (paraphrased positions, not quotes). Older lessons; new ones use `debate` blocks. */
  views: z.array(z.strictObject({ who: Text, person: Id.optional(), view: Text })).max(5).optional(),
  /** Works to name in an essay on the topic: author, title, year, what it gives. */
  literature: z.array(z.strictObject({ who: Text, work: Text, year: z.number().int().optional(), note: OptText })).max(10).optional(),
  /** Specific monograph chapters recommended for deeper reading (linked to Library). */
  reading: z.array(z.strictObject({ who: Text, work: Text, chapters: OptText, why: Text })).max(6).optional(),
  /** Historical map IDs from `modules/maps/atlas` directly attached to this lesson. */
  maps: z.array(Id).max(6).optional(),
  summary: z.array(Text).min(3).max(8),
  /**
   * What a good recall of the lesson contains — the checklist after the student writes the lesson down from memory.
   * One fact or idea per point (a date with its event, a cause, a person and what they did); `section` (from 1) is
   * where to reread a forgotten point.
   */
  points: z.array(z.strictObject({ text: Text, section: z.number().int().min(1).optional() })).min(4).max(16).optional(),
  /** Events whose dates the lesson drills; by default — dated events linked in the text and in `entities`. */
  dates: z.array(Id).max(12).optional(),
  entities: z.array(Id).min(3).max(30),
  quiz: z.array(QuestionSchema).min(3).max(12),
});

export const FRAGMENT_KEYS = ['events', 'persons', 'culture', 'terms', 'links', 'sources', 'decks', 'quizzes', 'maps', 'lessons'] as const;
export type FragmentKey = (typeof FRAGMENT_KEYS)[number];

export const FragmentSchema = z.strictObject({
  $schema: z.string().optional(),
  events: z.array(EventSchema).optional(),
  persons: z.array(PersonSchema).optional(),
  culture: z.array(CultureSchema).optional(),
  terms: z.array(TermSchema).optional(),
  links: z.array(LinkSchema).optional(),
  sources: z.array(SourceSchema).optional(),
  decks: z.array(DeckSchema).optional(),
  quizzes: z.array(QuizSchema).optional(),
  maps: z.array(MapSchema).optional(),
  lessons: z.array(LessonSchema).optional(),
});

export const PackManifestSchema = z.strictObject({
  $schema: z.string().optional(),
  id: Id,
  title: Text,
  description: OptText,
  version: z.string().regex(/^\d+\.\d+\.\d+$/, 'версия в формате 1.2.3'),
  authors: z.array(Text).optional(),
  license: OptText,
  /** Who produced the content: affects the «проверьте по учебнику» badge in the app. */
  generated: z.enum(['human', 'ai', 'mixed']).optional(),
  /** Packs whose ids this pack references. */
  requires: z.array(Id).optional(),
  /** Higher priority wins when two packs define the same id. */
  priority: z.number().int().optional(),
  cover: Asset.optional(),
  tags: z.array(Text).optional(),
});

/** Single-file form used for sharing / importing a pack inside the app. */
export const PackBundleSchema = z.strictObject({
  format: z.literal('stolypin-pack'),
  version: z.literal(1),
  pack: PackManifestSchema,
  fragments: z.array(FragmentSchema),
  /** Pictures shared by several questions: file name → data URL; a question refers to one as `image: "asset:<name>"`. */
  assets: z.record(z.string(), z.string()).optional(),
});

export type Period = z.infer<typeof PeriodSchema>;
export type EventItem = z.infer<typeof EventSchema>;
export type PersonItem = z.infer<typeof PersonSchema>;
export type CultureItem = z.infer<typeof CultureSchema>;
export type TermItem = z.infer<typeof TermSchema>;
export type LinkItem = z.infer<typeof LinkSchema>;
export type SourceItem = z.infer<typeof SourceSchema>;
export type CardItem = z.infer<typeof CardSchema>;
export type DeckItem = z.infer<typeof DeckSchema>;
export type Question = z.infer<typeof QuestionSchema>;
export type QuestionType = Question['type'];
export type QuizItem = z.infer<typeof QuizSchema>;
export type MapItem = z.infer<typeof MapSchema>;
export type LessonItem = z.infer<typeof LessonSchema>;
export type Fragment = z.infer<typeof FragmentSchema>;
export type PackManifest = z.infer<typeof PackManifestSchema>;
export type PackBundle = z.infer<typeof PackBundleSchema>;

export const EVENT_TAG_LABELS: Record<(typeof EVENT_TAGS)[number], string> = {
  politics: 'Политика', war: 'Война', reform: 'Реформа', economy: 'Экономика', society: 'Общество',
  church: 'Церковь', culture: 'Культура', foreign: 'Внешняя политика', uprising: 'Восстание',
  law: 'Право', science: 'Наука', dynasty: 'Династия', territory: 'Территория',
};
export const PERSON_TAG_LABELS: Record<(typeof PERSON_TAGS)[number], string> = {
  ruler: 'Правитель', statesman: 'Государственный деятель', military: 'Военачальник',
  church: 'Церковный деятель', culture: 'Деятель культуры', science: 'Учёный',
  revolutionary: 'Революционер', reformer: 'Реформатор', writer: 'Писатель', artist: 'Художник',
  historian: 'Историк', diplomat: 'Дипломат', rebel: 'Предводитель восстания',
  explorer: 'Путешественник', entrepreneur: 'Предприниматель',
};
export const CULTURE_KIND_LABELS: Record<(typeof CULTURE_KINDS)[number], string> = {
  architecture: 'Архитектура', icon: 'Иконопись', painting: 'Живопись', literature: 'Литература',
  chronicle: 'Летописание', sculpture: 'Скульптура', music: 'Музыка', theatre: 'Театр',
  cinema: 'Кино', science: 'Наука и техника', applied: 'Прикладное искусство', document: 'Документ',
};
export const SOURCE_KIND_LABELS: Record<(typeof SOURCE_KINDS)[number], string> = {
  chronicle: 'Летопись', law: 'Правовой акт', letter: 'Письмо', memoir: 'Мемуары', decree: 'Указ',
  treaty: 'Договор', speech: 'Речь', literature: 'Литература', document: 'Документ', press: 'Пресса',
};
export const LINK_TYPE_LABELS: Record<(typeof LINK_TYPES)[number], string> = {
  cause: 'причина', 'part-of': 'часть', participant: 'участник', leader: 'руководитель',
  author: 'автор', successor: 'преемник', parent: 'родитель', spouse: 'супруги', ally: 'союзники',
  opponent: 'противники', influence: 'влияние', related: 'связь',
};
export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  single: 'Один ответ', multiple: 'Несколько ответов', order: 'Хронология', match: 'Соответствие',
  year: 'Год', text: 'Ответ словом', hints: 'По подсказкам', errors: 'Найди ошибки', open: 'Развёрнутый ответ',
};
