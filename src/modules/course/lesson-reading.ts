/**
 * «Библиотека ↔ Уроки» (Этап 5):
 * combines explicit `lesson.reading` monograph chapter pointers with curated epoch monographs
 * (`content/guides/reading.json` & `content/packs/biblioteka`) and matches them against books
 * the student has already imported into IndexedDB (`db.books`) so lessons open straight into the Reader.
 */
import type { LessonItem, SourceItem } from '$lib/core/content/schema';
import type { BookMeta } from '$lib/core/db';
import type { CoreBook, GuideItem } from '$lib/core/guides';

export interface LessonReadingItem {
  who: string;
  work: string;
  chapters?: string;
  why: string;
  origin: 'lesson' | 'catalog' | 'guide';
  /** Present when a matching book is already imported onto the user's Library shelf. */
  bookId?: string;
  bookProgress?: number;
}

const STOPWORDS = new Set([
  'история',
  'истории',
  'россии',
  'россия',
  'русской',
  'русского',
  'русский',
  'российской',
  'империи',
  'века',
  'веке',
  'веков',
  'года',
  'годы',
  'годов',
  'государства',
  'государство',
  'очерки',
  'книга',
  'часть',
  'глава',
  'учебник',
  'монография',
  'статья',
  'время',
  'времени',
  'эпохи',
  'эпоха',
  'начало',
  'начала',
  'конец',
  'конца',
  'половины',
  'второй',
  'первой',
]);

function norm(s: string): string {
  return s
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^a-zа-я0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Extracts likely Russian/Latin surnames (≥ 4 chars, ignoring initials like «П.А.»). */
export function extractSurnames(author: string): string[] {
  const cleaned = norm(author);
  if (!cleaned) return [];
  return cleaned
    .split(' ')
    .filter((w) => w.length >= 4 && !/^\d+$/.test(w) && !STOPWORDS.has(w))
    .map((w) => w.slice(0, 7));
}

/** Extracts meaningful title tokens (length ≥ 4, excluding broad generic words). */
export function titleTokens(title: string): string[] {
  const cleaned = norm(title);
  if (!cleaned) return [];
  const out: string[] = [];
  for (const w of cleaned.split(' ')) {
    if (w.length < 4 || STOPWORDS.has(w)) continue;
    out.push(w.slice(0, 6));
  }
  return [...new Set(out)];
}

/** Splits a flat guide string like `«Скрынников Р.Г. Михаил Романов»` into author + work when possible. */
export function parseGuideTitle(raw: string): { who: string; work: string } {
  // Pattern: `Фамилия И.О. Название...` or `И. О. Фамилия. Название...`
  const m1 = /^([А-ЯЁA-Z][а-яёa-z-]+(?:\s+[А-ЯЁA-Z]\.(?:\s*[А-ЯЁA-Z]\.)?))\s+(.+)$/.exec(raw.trim());
  if (m1) return { who: m1[1]!.trim(), work: m1[2]!.trim() };
  const m2 = /^([А-ЯЁA-Z]\.(?:\s*[А-ЯЁA-Z]\.)?\s+[А-ЯЁA-Z][а-яёa-z-]+)\.\s+(.+)$/.exec(raw.trim());
  if (m2) return { who: m2[1]!.trim(), work: m2[2]!.trim() };
  return { who: '', work: raw.trim() };
}

/** Matches a monograph reference (`who` + `work`) to a book imported onto the user's Library shelf. */
export function matchShelfBook(
  ref: { who: string; work: string },
  shelfBooks: readonly BookMeta[],
): BookMeta | undefined {
  if (!shelfBooks.length) return undefined;
  const refSurnames = extractSurnames(ref.who);
  const refTitleTokens = titleTokens(ref.work);

  let best: { book: BookMeta; score: number } | undefined;
  for (const b of shelfBooks) {
    const hay = norm(`${b.author ?? ''} ${b.title} ${b.fileName ?? ''}`);
    if (!hay) continue;
    const surnameHits = refSurnames.filter((s) => hay.includes(s)).length;
    const titleHits = refTitleTokens.filter((t) => hay.includes(t)).length;

    let score = 0;
    if (surnameHits > 0 && titleHits > 0) {
      score = surnameHits * 5 + titleHits * 3;
    } else if (surnameHits > 0 && refTitleTokens.length === 0) {
      score = surnameHits * 4;
    } else if (titleHits >= 2 && (refTitleTokens.length <= 3 || titleHits / refTitleTokens.length >= 0.5)) {
      score = titleHits * 3;
    }
    if (score > 0 && (!best || score > best.score)) {
      best = { book: b, score };
    }
  }
  return best?.book;
}

function dedupKey(who: string, work: string): string {
  const s = extractSurnames(who)[0] ?? '';
  const t = titleTokens(work).slice(0, 2).join('_') || norm(work).slice(0, 24);
  return `${s}|${t}`;
}

/**
 * Returns up to `limit` monograph reading recommendations for a lesson:
 * 1) Explicit `lesson.reading` items (highest priority, chapter-specific),
 * 2) Topic-matched books from `biblioteka` (`catalogSources`), `coreBooks`, and `guideRead`,
 * 3) Curated epoch `coreBooks` fallback so every lesson points to grounded historiography.
 */
export function recommendationsForLesson(input: {
  lesson: Pick<LessonItem, 'title' | 'period' | 'reading' | 'literature' | 'sections'>;
  coreBooks: readonly CoreBook[];
  guideRead: readonly GuideItem[];
  catalogSources: readonly SourceItem[];
  shelfBooks: readonly BookMeta[];
  limit?: number;
}): LessonReadingItem[] {
  const limit = input.limit ?? 3;
  const seen = new Set<string>();
  const out: LessonReadingItem[] = [];

  const attach = (item: Omit<LessonReadingItem, 'bookId' | 'bookProgress'>): boolean => {
    const k = dedupKey(item.who, item.work);
    if (seen.has(k)) return false;
    seen.add(k);
    const matched = matchShelfBook(item, input.shelfBooks);
    out.push({
      ...item,
      bookId: matched?.id,
      bookProgress: matched?.progress,
    });
    return true;
  };

  // 1. Explicit per-lesson monograph chapters first.
  for (const r of input.lesson.reading ?? []) {
    attach({ who: r.who, work: r.work, chapters: r.chapters, why: r.why, origin: 'lesson' });
    if (out.length >= limit) return out;
  }

  // Build lesson relevance signals (title + section titles + cited essay historians).
  const lessonHay = norm(
    [
      input.lesson.title,
      ...input.lesson.sections.map((s) => s.title),
      ...(input.lesson.literature ?? []).map((w) => `${w.who} ${w.work}`),
    ].join(' '),
  );
  const lessonSurnames = new Set(
    (input.lesson.literature ?? []).flatMap((w) => extractSurnames(w.who)),
  );
  const lessonWords = new Set(titleTokens(`${input.lesson.title} ${input.lesson.sections.map((s) => s.title).join(' ')}`));

  type Candidate = {
    who: string;
    work: string;
    why: string;
    origin: 'catalog' | 'guide';
    score: number;
  };
  const candidates: Candidate[] = [];

  const scoreRef = (who: string, work: string, extraText: string, base: number): number => {
    let score = base;
    for (const s of extractSurnames(who)) {
      if (lessonSurnames.has(s)) score += 6;
      else if (lessonHay.includes(s)) score += 3;
    }
    const toks = titleTokens(`${work} ${extraText}`);
    for (const t of toks) {
      if (lessonWords.has(t)) score += 3;
      else if (lessonHay.includes(t)) score += 1;
    }
    // Bonus if the user already has this exact book on their Library shelf!
    if (matchShelfBook({ who, work }, input.shelfBooks)) score += 4;
    return score;
  };

  // 2a. Books from `biblioteka` pack matching this epoch.
  for (const s of input.catalogSources) {
    if (s.kind !== 'literature' || s.period !== input.lesson.period) continue;
    const who = s.authorName ?? '';
    candidates.push({
      who,
      work: s.title,
      why: s.excerpt,
      origin: 'catalog',
      score: scoreRef(who, s.title, s.excerpt, 1),
    });
  }

  // 2b. Core curated monographs from `content/guides/reading.json` (`core`).
  for (const b of input.coreBooks) {
    candidates.push({
      who: b.author,
      work: b.title,
      why: b.detail ?? 'Базовая монография по эпохе из плана подготовки',
      origin: 'guide',
      score: scoreRef(b.author, b.title, b.detail ?? '', 2),
    });
  }

  // 2c. Period-specific reading list (`guide.read`), skipping external-only links without author/book.
  for (const g of input.guideRead) {
    if (g.url) continue;
    const parsed = parseGuideTitle(g.title);
    if (!parsed.who) continue;
    candidates.push({
      who: parsed.who,
      work: parsed.work,
      why: g.detail?.replace(/Читать онлайн:\s*\S+/gi, '').trim() || 'Дополнительное чтение по теме эпохи',
      origin: 'guide',
      score: scoreRef(parsed.who, parsed.work, g.detail ?? '', 1),
    });
  }

  candidates.sort((a, b) => b.score - a.score);
  for (const c of candidates) {
    if (out.length >= limit) break;
    // When explicit per-lesson chapters exist, only append extra items with a strong topical/author match.
    if ((input.lesson.reading?.length ?? 0) > 0 && c.score < 8) continue;
    // Skip narrow catalog monographs that have zero topical match to this lesson (keep broad coreBooks instead).
    if (c.origin === 'catalog' && c.score <= 2) continue;
    attach({ who: c.who, work: c.work, why: c.why, origin: c.origin });
  }

  return out;
}
