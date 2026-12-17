/**
 * Contextual linkage between a Course lesson and the rest of the app (maps & games):
 *  - Collects every entity ID mentioned in a lesson (`entities`, `dates`, inline `[[id]]` links).
 *  - Resolves relevant offline historical maps (explicit `lesson.maps` + inline `map` blocks +
 *    automatic overlap with `HISTORICAL_MAPS` by period, point entity links, and distinctive stems).
 *  - Filters game pools (Chronology, Year-Sniper, Who Am I, Under Which Ruler) to the lesson's
 *    own entities so every lesson offers 1-tap contextual practice (`?lesson=<id>`).
 */
import type { CultureItem, EventItem, LessonItem, PersonItem } from '$lib/core/content/schema';
import { findCourseMapById, HISTORICAL_MAPS, type HistoricalMap } from '$lib/modules/maps/atlas';

const INLINE_REF_RE = /\[\[([a-z0-9-]+)(?:\|[^\]]+)?\]\]/g;

const STOP_STEMS = new Set([
  'росси', 'русс', 'совет', 'ссср', 'госуд', 'импер', 'войн', 'эпох', 'века', 'век',
  'годы', 'годов', 'истор', 'полит', 'внешн', 'внутр', 'рефор', 'культ', 'право',
  'обществ', 'власт', 'после', 'начал', 'конец', 'перв', 'втор', 'вели', 'царст',
  'княж', 'стра', 'народ', 'земл', 'вопр', 'криз', 'экон', 'арми', 'флот', 'битв',
  'поход', 'осад', 'движ', 'восст', 'мир', 'союз', 'межд', 'разде',
]);

function extractStems(text: string): Set<string> {
  const out = new Set<string>();
  const words = text
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^a-zа-я0-9]+/g, ' ')
    .split(/\s+/);
  for (const w of words) {
    if (w.length < 5) continue;
    const stem = w.slice(0, Math.min(w.length, 6));
    if (STOP_STEMS.has(stem) || STOP_STEMS.has(w.slice(0, 5))) continue;
    out.add(stem);
  }
  return out;
}

/** Collects every KB entity ID tied to a lesson (`entities`, `dates`, and inline `[[id]]` links). */
export function lessonEntityIds(lesson: Pick<LessonItem, 'entities' | 'dates' | 'sections' | 'points'>): Set<string> {
  const ids = new Set<string>();
  for (const id of lesson.entities) ids.add(id);
  for (const id of lesson.dates ?? []) ids.add(id);

  const scan = (s?: string) => {
    if (!s) return;
    INLINE_REF_RE.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = INLINE_REF_RE.exec(s)) !== null) ids.add(m[1]!);
  };

  for (const sec of lesson.sections) {
    scan(sec.text);
    for (const b of sec.blocks ?? []) {
      if (b.type === 'document' && b.source) ids.add(b.source);
      if (b.type === 'debate') {
        for (const p of b.positions) if (p.person) ids.add(p.person);
      }
      scan(JSON.stringify(b));
    }
  }
  for (const pt of lesson.points ?? []) scan(pt.text);
  return ids;
}

/**
 * Resolves offline historical maps relevant to a lesson:
 *  1) Explicit `lesson.maps` and inline `{ type: 'map', mapId }` blocks (always first).
 *  2) Maps from `allMaps` in the same period that share point `entityId`s or distinctive title stems.
 */
export function mapsForLesson(
  lesson: Pick<LessonItem, 'period' | 'title' | 'entities' | 'dates' | 'sections' | 'points' | 'maps'>,
  allMaps: readonly HistoricalMap[] = HISTORICAL_MAPS,
  limit = 6,
): HistoricalMap[] {
  const byId = new Map(allMaps.map((m) => [m.id, m]));
  const picked: HistoricalMap[] = [];
  const seen = new Set<string>();
  const courseImages = new Set<string>();

  const addExplicit = (id: string) => {
    const courseMap = findCourseMapById(id);
    if (courseMap) courseImages.add(courseMap.image);
    const m = byId.get(id) ?? courseMap;
    if (m && !seen.has(m.id)) {
      seen.add(m.id);
      picked.push(m);
    }
  };

  for (const id of lesson.maps ?? []) addExplicit(id);
  for (const sec of lesson.sections) {
    for (const b of sec.blocks ?? []) {
      if (b.type === 'map') addExplicit(b.mapId);
    }
  }

  const ids = lessonEntityIds(lesson);
  const titleStems = extractStems(lesson.title);
  const scored: { map: HistoricalMap; score: number }[] = [];

  for (const m of allMaps) {
    if (seen.has(m.id) || courseImages.has(m.image) || m.period !== lesson.period) continue;
    let entityHits = 0;
    for (const pt of m.points) {
      if (pt.entityId && ids.has(pt.entityId)) entityHits++;
    }
    const mapStems = extractStems(`${m.title} ${m.shortTitle}`);
    let stemHits = 0;
    for (const st of mapStems) {
      if (titleStems.has(st)) stemHits++;
    }
    const score = entityHits * 3 + stemHits * 2;
    if (score >= 2) scored.push({ map: m, score });
  }

  scored.sort((a, b) => b.score - a.score);
  for (const { map } of scored) {
    if (picked.length >= limit) break;
    picked.push(map);
  }
  return picked.slice(0, limit);
}

export interface LessonGamePools {
  chronologyEvents: EventItem[];
  chronologyCulture: CultureItem[];
  sniperEvents: EventItem[];
  whoamiPersons: PersonItem[];
  reignEvents: EventItem[];
}

export interface LessonGameSource {
  events: readonly EventItem[];
  persons: readonly PersonItem[];
  culture: readonly CultureItem[];
  rulersOn: (e: EventItem) => readonly { kind: string }[];
}

/** Filters the four games' item pools strictly to entities taught in a given lesson. */
export function buildLessonGamePools(
  lesson: Pick<LessonItem, 'period' | 'entities' | 'dates' | 'sections' | 'points'>,
  src: LessonGameSource,
): LessonGamePools {
  const ids = lessonEntityIds(lesson);
  const chronologyEvents = src.events.filter((e) => ids.has(e.id));
  const chronologyCulture = src.culture.filter((c) => ids.has(c.id));
  const sniperEvents = chronologyEvents.filter((e) => !e.circa);
  const whoamiPersons = src.persons.filter((p) => ids.has(p.id) && (p.hints?.length ?? 0) >= 3);
  const reignEvents = chronologyEvents.filter(
    (e) => e.scope !== 'world' && src.rulersOn(e).filter((r) => r.kind === 'head').length === 1,
  );
  return { chronologyEvents, chronologyCulture, sniperEvents, whoamiPersons, reignEvents };
}

export interface LessonGameSummary {
  chronology: number;
  sniper: number;
  whoami: number;
  reign: number;
}

export const GAME_MIN = {
  chronology: 4,
  sniper: 4,
  whoami: 3,
  reign: 3,
} as const;

export function lessonGameSummary(pools: LessonGamePools): LessonGameSummary {
  return {
    chronology: Math.max(pools.chronologyEvents.length, pools.chronologyCulture.length),
    sniper: pools.sniperEvents.length,
    whoami: pools.whoamiPersons.length,
    reign: pools.reignEvents.length,
  };
}
