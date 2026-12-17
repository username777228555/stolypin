import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { findMapById, HISTORICAL_MAPS } from './atlas';

const targets = [
  ['map-volga-torgi', 'volga-customs-civil.svg', '04-c17.json', 'l-c17-bunty', 1, 3],
  ['map-paris-1856-commerce', 'paris-1856-commerce.svg', '06-c19.json', 'l-c19-krymskaya', 3, 2],
  ['map-portsmouth-legal-1905', 'portsmouth-legal-1905.svg', '07-revolution.json', 'l-revolution-yaponskaya', 4, 2],
] as const;

for (const [id, file, pack, lessonId, section, points] of targets) {
  test(`${id} is an explicitly scoped civil lesson view, not an original atlas route`, () => {
    assert.equal(HISTORICAL_MAPS.length, 58);
    assert.ok(!HISTORICAL_MAPS.some((map) => map.id === id));
    const map = findMapById(id);
    assert.ok(map);
    assert.equal(map.routes.length, 0);
    assert.equal(map.points.length, points);
    assert.equal(map.license, 'CC BY-SA 4.0');
    assert.match(map.credit, /Natural Earth/);
    assert.ok(map.imageAlt && map.imageAlt.length > 40);
    assert.ok(map.points.every(({ x, y, mask }) => x > 2 && x < 98 && y > 2 && y < 98 && mask));
    assert.equal(map.image, `/content/maps/${file}`);
    const svg = readFileSync('public' + map.image, 'utf8');
    assert.doesNotMatch(svg, /<(?:script|use|image|foreignObject)\b|(?:href|src)\s*=/);
    const data = JSON.parse(readFileSync(`content/packs/osnova/data/${pack}`, 'utf8'));
    const lesson = data.lessons.find((item: { id: string }) => item.id === lessonId);
    assert.equal(lesson.sections[section].blocks.at(-1).mapId, id);
  });
}
