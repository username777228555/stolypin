import assert from 'node:assert/strict';
import test from 'node:test';
import { APPROXIMATE_YEAR_TOLERANCE, chooseDateOrder, groupDateMatches } from './date-drill';

const item = (title: string, year: number, circa = false) => ({ title, year, circa });
const label = (value: ReturnType<typeof item>) => value.title;
const year = (value: ReturnType<typeof item>) => String(value.year);

test('seven events in one year offer neither impossible matching nor arbitrary chronology', () => {
  const dates = Array.from({ length: 7 }, (_, index) => item(`Событие ${index}`, 1917));
  assert.deepEqual(groupDateMatches(dates, year, label), []);
  assert.deepEqual(chooseDateOrder(dates, label), []);
});

test('visible year and title keys are both unique; distinct dates still get balanced match groups', () => {
  const distinct = [item('А', 1724), item('Б', 1725), item('В', 1730), item('Г', 1755), item('Д', 1757)];
  assert.deepEqual(groupDateMatches(distinct, year, label).map((group) => group.length), [3, 2]);
  const dates = [...distinct, item('Е', 1757), item('А', 1760)];
  const groups = groupDateMatches(dates, year, label);
  assert.equal(groups.flat().length, dates.length);
  for (const group of groups) {
    assert.ok(group.length >= 2 && group.length <= 4);
    assert.equal(new Set(group.map(year)).size, group.length);
    assert.equal(new Set(group.map(label)).size, group.length);
  }
});

test('order allows only separated years and does not give approximate dates a stricter tolerance', () => {
  const dates = [item('А', 1757, true), item('Б', 1759), item('В', 1757), item('А', 1775),
    item('Г', 1725), item('Д', 1761), item('Е', 1800)];
  const ordered = chooseDateOrder(dates, label);
  assert.equal(APPROXIMATE_YEAR_TOLERANCE, 3);
  assert.deepEqual(ordered.map((value) => value.year), [1725, 1757, 1761, 1800]);
  assert.equal(ordered[1]?.circa, true);
});
