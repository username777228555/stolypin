import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { EventItem, LessonItem, PersonItem, CultureItem } from '$lib/core/content/schema';
import { HISTORICAL_MAPS } from '$lib/modules/maps/atlas';
import {
  buildLessonGamePools,
  GAME_MIN,
  lessonEntityIds,
  lessonGameSummary,
  mapsForLesson,
} from './lesson-links';

function loadOsnova() {
  const dir = path.resolve(process.cwd(), 'content/packs/osnova/data');
  const lessons: LessonItem[] = [];
  const events: EventItem[] = [];
  const persons: PersonItem[] = [];
  const culture: CultureItem[] = [];
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
    const raw = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) as {
      lessons?: LessonItem[];
      events?: EventItem[];
      persons?: PersonItem[];
      culture?: CultureItem[];
    };
    if (raw.lessons) lessons.push(...raw.lessons);
    if (raw.events) events.push(...raw.events);
    if (raw.persons) persons.push(...raw.persons);
    if (raw.culture) culture.push(...raw.culture);
  }
  return { lessons, events, persons, culture };
}

test('lessonEntityIds gathers entities, dates, and inline [[id]] references', () => {
  const { lessons } = loadOsnova();
  const sample = lessons.find((l) => l.id === 'l-war-moskva') ?? lessons[0]!;
  const ids = lessonEntityIds(sample);
  for (const id of sample.entities) assert.ok(ids.has(id));
  assert.ok(ids.size >= sample.entities.length);
});

test('mapsForLesson matches relevant offline historical maps across military lessons', () => {
  const { lessons } = loadOsnova();
  const byId = new Map(lessons.map((l) => [l.id, l]));

  const moskva = byId.get('l-war-moskva');
  assert.ok(moskva, 'Expected l-war-moskva lesson');
  const moskvaMaps = mapsForLesson(moskva, HISTORICAL_MAPS);
  assert.ok(
    moskvaMaps.some((m) => m.id === 'map-moscow-defense-1941' || m.id === 'map-ww2-1941'),
    `Expected Moscow 1941 map, got: ${moskvaMaps.map((m) => m.id).join(', ')}`,
  );

  const leningrad = byId.get('l-war-leningrad');
  assert.ok(leningrad, 'Expected l-war-leningrad lesson');
  const lenMaps = mapsForLesson(leningrad, HISTORICAL_MAPS);
  assert.ok(
    lenMaps.some((m) => m.id === 'map-leningrad-blockade' || m.id === 'map-iskra-1943'),
    `Expected Leningrad map, got: ${lenMaps.map((m) => m.id).join(', ')}`,
  );

  const kavkaz = byId.get('l-c19-kavkaz');
  assert.ok(kavkaz, 'Expected l-c19-kavkaz lesson');
  const kavMaps = mapsForLesson(kavkaz, HISTORICAL_MAPS);
  assert.ok(
    kavMaps.some((m) => m.id === 'map-caucasus'),
    `Expected Caucasus map, got: ${kavMaps.map((m) => m.id).join(', ')}`,
  );

  const matchedCount = lessons.filter((l) => mapsForLesson(l, HISTORICAL_MAPS).length > 0).length;
  assert.ok(matchedCount >= 35, `Expected >= 35 lessons matched with maps, got ${matchedCount}`);
});

test('mapsForLesson honors explicit lesson.maps and inline map blocks first', () => {
  const { lessons } = loadOsnova();
  const base = lessons[0]!;
  const custom: LessonItem = {
    ...base,
    maps: ['map-poltava-1709'],
    sections: [
      ...base.sections,
      {
        title: 'Схема',
        text: 'Разбор кампании.',
        blocks: [{ type: 'map', mapId: 'map-borodino-1812' }],
      },
    ],
  };
  const res = mapsForLesson(custom, HISTORICAL_MAPS);
  assert.equal(res[0]?.id, 'map-poltava-1709');
  assert.equal(res[1]?.id, 'map-borodino-1812');
});

test('an explicit course map replaces the inferred duplicate artwork just for that lesson', () => {
  const base = loadOsnova().lessons.find((lesson) => lesson.id === 'l-c17-ukraina')!;
  const withoutCourseView: LessonItem = {
    ...base,
    sections: base.sections.map((section) => ({
      ...section,
      blocks: section.blocks?.filter((block) => block.type !== 'map'),
    })),
  };
  assert.ok(mapsForLesson(withoutCourseView).some((map) => map.id === 'map-andrusovo'));
  const withCourseView: LessonItem = {
    ...withoutCourseView,
    sections: withoutCourseView.sections.map((section, index) => index === 1 ? {
      ...section,
      blocks: [...(section.blocks ?? []), { type: 'map', mapId: 'map-andrusovo-boundaries' }],
    } : section),
  };
  const resolved = mapsForLesson(withCourseView);
  assert.equal(resolved[0]?.id, 'map-andrusovo-boundaries');
  assert.equal(resolved.filter((map) => map.image === resolved[0]?.image).length, 1);
  assert.ok(!resolved.some((map) => map.id === 'map-andrusovo'));
});

test('buildLessonGamePools builds non-empty contextual pools across core lessons', () => {
  const { lessons, events, persons, culture } = loadOsnova();
  let chronoReady = 0;
  let sniperReady = 0;
  let whoamiReady = 0;
  for (const l of lessons) {
    const pools = buildLessonGamePools(l, {
      events,
      persons,
      culture,
      rulersOn: () => [{ kind: 'head' }],
    });
    const sum = lessonGameSummary(pools);
    if (sum.chronology >= GAME_MIN.chronology) chronoReady++;
    if (sum.sniper >= GAME_MIN.sniper) sniperReady++;
    if (sum.whoami >= GAME_MIN.whoami) whoamiReady++;
  }
  assert.ok(chronoReady >= 100, `Expected >= 100 lessons ready for Chronology, got ${chronoReady}`);
  assert.ok(sniperReady >= 80, `Expected >= 80 lessons ready for Year-Sniper, got ${sniperReady}`);
  assert.ok(whoamiReady >= 50, `Expected >= 50 lessons ready for WhoAmI, got ${whoamiReady}`);
});
