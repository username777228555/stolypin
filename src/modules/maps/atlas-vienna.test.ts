import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { findMapById, HISTORICAL_MAPS } from './atlas';

test('Vienna geography is uniquely linked from one lesson without altering the general map list', () => {
  const id = 'map-vienna-act-1815';
  const map = findMapById(id);
  assert.ok(map);
  assert.equal(HISTORICAL_MAPS.length, 58);
  assert.ok(!HISTORICAL_MAPS.some((row) => row.id === id));
  assert.equal(map.routes.length, 0);
  assert.equal(map.credit.includes('Natural Earth 5.1.2'), true);
  assert.equal(map.license, 'CC BY-SA 4.0');
  assert.equal(new Set(map.points.map((row) => row.id)).size, 4);
  assert.ok(map.points.every((p) => p.mask && p.x >= 2 && p.x <= 98 && p.y >= 2 && p.y <= 98));
  const data = JSON.parse(readFileSync('content/packs/osnova/data/06-c19.json', 'utf8'));
  const candidates = data.lessons.flatMap((lesson: { id: string; sections: Array<{ blocks?: Array<{ mapId?: string }> }> }) => lesson.sections.flatMap((section, index) => section.blocks?.filter((block) => block.mapId === id).map((block) => ({ id: lesson.id, index, block })) ?? []));
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0]?.id, 'l-c19-1812-po-datam');
  assert.equal(candidates[0]?.index, 4);
  const svg = readFileSync('public' + map.image, 'utf8');
  assert.match(svg, /viewBox="0 0 760 900"/);
  assert.match(svg, /Точки — не границы территорий/);
  assert.doesNotMatch(svg, /<(?:script|use|image|foreignObject)\b|(?:href|src)\s*=/);
});
