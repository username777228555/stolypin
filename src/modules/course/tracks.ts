/**
 * Course branches («ветки курса»): separates the core historical spine (politics, state institutions,
 * reforms, economy, wars, diplomacy + 1 overarching cultural overview per epoch) from specialized
 * culture/arts branches and auxiliary olympiad topics (ВИД, awards, cities, dates drills, memoirs).
 *
 * Explicit `lesson.track` in JSON always wins; curated ID maps guarantee clean, consistent branching
 * across all 182 existing lessons without requiring mass JSON rewrites.
 */
import type { CourseTrack, LessonItem } from '$lib/core/content/schema';

export type { CourseTrack };

export interface TrackInfo {
  id: CourseTrack;
  /** Short 1-word tab label that fits cleanly on narrow 360px screens. */
  label: string;
  /** Full branch heading. */
  title: string;
  /** Clear 1-line subtitle explaining what lives inside the branch. */
  description: string;
}

export const TRACK_LIST: readonly TrackInfo[] = [
  {
    id: 'core',
    label: 'Основной',
    title: 'Основной курс',
    description: 'Политика, реформы, войны, экономика, сословия и обзор культуры эпохи',
  },
  {
    id: 'culture',
    label: 'Культура',
    title: 'Культура и искусство',
    description: 'Живопись, архитектура, музыка, литература, наука и кино по эпохам',
  },
  {
    id: 'special',
    label: 'Спецтемы',
    title: 'Спецтемы',
    description: 'Ордена, города, деньги, мемуары, договоры, хронология и вспомогательные дисциплины',
  },
] as const;

export const TRACK_BY_ID: Record<CourseTrack, TrackInfo> = {
  core: TRACK_LIST[0]!,
  culture: TRACK_LIST[1]!,
  special: TRACK_LIST[2]!,
};

/**
 * Specialized art, architecture, music, literature, cinema, and science lessons moved into the
 * dedicated «Культура и искусство» branch. Every epoch STILL keeps its main overarching culture
 * overview lesson inside «Основной курс» so no epoch has a cultural blind spot.
 */
export const CULTURE_TRACK_IDS: ReadonlySet<string> = new Set([
  'l-udel-kultura-xiv-xv',
  'l-c18-petr-kultura',
  'l-c18-arkhitektura',
  'l-c18-literatura-teatr',
  'l-c18-nauka-ekspeditsii',
  'l-c19-arkhitektura-skulptura',
  'l-c19-zhivopis-1',
  'l-c19-peredvizhniki',
  'l-c19-istoriya-na-kholste',
  'l-c19-muzyka',
  'l-c19-literatura-poreformennaya',
  'l-c19-nauka',
  'l-c19-obrazovanie',
  'l-c19-moreplavateli',
  'l-c19-istoricheskaya-nauka',
  'l-revolution-iskusstvo',
  'l-revolution-vekhi',
  'l-interwar-kultura-kto-chto',
  'l-interwar-arktika',
  'l-war-iskusstvo',
  'l-late-ussr-kultura-1965-1991',
  'l-late-ussr-sovetskiy-stil',
  'l-late-ussr-pamyat-o-voyne',
]);

/**
 * Auxiliary disciplines (ВИД), orders/awards, cities, date-drill summaries, treaties/memoirs readers,
 * and cross-epoch money/historiography drills moved into the «Спецтемы и ВИД» branch.
 */
export const SPECIAL_TRACK_IDS: ReadonlySet<string> = new Set([
  'l-muscovy-goroda-kreposti',
  'l-muscovy-vspomogatelnye-distsipliny',
  'l-c18-pobedy-po-datam',
  'l-c18-ordena',
  'l-c18-goroda-imperii',
  'l-c19-1812-po-datam',
  'l-c19-dogovory',
  'l-c19-goroda-rubezhey',
  'l-c19-denezhnye-reformy',
  'l-war-nagrady',
  'l-war-geroi',
  'l-war-taynaya-voyna',
  'l-late-ussr-memuary',
  'l-late-ussr-istoriki-xx-veka',
  'l-late-ussr-denezhnye-reformy',
  'l-late-ussr-pochetnye-zvaniya-gorodov',
]);

export function lessonTrack(lesson: Pick<LessonItem, 'id' | 'track'>): CourseTrack {
  if (lesson.track) return lesson.track;
  if (CULTURE_TRACK_IDS.has(lesson.id)) return 'culture';
  if (SPECIAL_TRACK_IDS.has(lesson.id)) return 'special';
  return 'core';
}

export function lessonsInTrack(lessons: readonly LessonItem[], track: CourseTrack): LessonItem[] {
  return lessons.filter((l) => lessonTrack(l) === track);
}

export function trackCounts(lessons: readonly LessonItem[]): Record<CourseTrack, number> {
  const counts: Record<CourseTrack, number> = { core: 0, culture: 0, special: 0 };
  for (const l of lessons) counts[lessonTrack(l)]++;
  return counts;
}

/** Previous & next lesson strictly inside the same track, so a student stays on their chosen branch. */
export function adjacentInTrack(
  lessons: readonly LessonItem[],
  currentId: string,
): { prev?: LessonItem; next?: LessonItem; track?: CourseTrack } {
  const cur = lessons.find((l) => l.id === currentId);
  if (!cur) return {};
  const track = lessonTrack(cur);
  const inTrack = lessonsInTrack(lessons, track);
  const idx = inTrack.findIndex((l) => l.id === currentId);
  if (idx === -1) return { track };
  return {
    track,
    prev: idx > 0 ? inTrack[idx - 1] : undefined,
    next: idx + 1 < inTrack.length ? inTrack[idx + 1] : undefined,
  };
}

/** Splits an epoch's lessons into the main vertical trunk (`core`) and its two side branches (`special`, `culture`). */
export function epochBranches(
  lessons: readonly LessonItem[],
  periodId: string,
): { core: LessonItem[]; special: LessonItem[]; culture: LessonItem[] } {
  const core: LessonItem[] = [];
  const special: LessonItem[] = [];
  const culture: LessonItem[] = [];
  for (const l of lessons) {
    if (l.period !== periodId) continue;
    const t = lessonTrack(l);
    if (t === 'culture') culture.push(l);
    else if (t === 'special') special.push(l);
    else core.push(l);
  }
  const byOrder = (a: LessonItem, b: LessonItem) => a.order - b.order;
  return {
    core: core.sort(byOrder),
    special: special.sort(byOrder),
    culture: culture.sort(byOrder),
  };
}
