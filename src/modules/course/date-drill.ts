/** Plan exercises only when their visible labels have an unambiguous answer. */
export const APPROXIMATE_YEAR_TOLERANCE = 3;
const MAX_MATCH_PAIRS = 4;

export function groupDateMatches<T>(items: readonly T[], year: (item: T) => string, title: (item: T) => string): T[][] {
  const pairs = items.map((item) => ({ item, year: year(item), title: title(item) }));
  const yearUse = new Map<string, number>();
  const titleUse = new Map<string, number>();
  let groupCount = Math.ceil(pairs.length / MAX_MATCH_PAIRS);
  for (const pair of pairs) {
    const years = (yearUse.get(pair.year) ?? 0) + 1;
    const titles = (titleUse.get(pair.title) ?? 0) + 1;
    yearUse.set(pair.year, years);
    titleUse.set(pair.title, titles);
    groupCount = Math.max(groupCount, years, titles);
  }
  // Start with enough groups for repeated labels, and balance short groups first.
  const groups = Array.from({ length: groupCount }, (): typeof pairs => []);
  for (const pair of pairs) {
    let chosen: typeof pairs | undefined;
    for (const group of groups) {
      if (group.length < MAX_MATCH_PAIRS && group.length < (chosen?.length ?? Infinity) &&
          !group.some((entry) => entry.year === pair.year || entry.title === pair.title)) chosen = group;
    }
    if (chosen) chosen.push(pair);
    else groups.push([pair]);
  }
  // A single visible pair isn't a matching exercise; it still appears in year recall.
  return groups.filter((group) => group.length >= 2).map((group) => group.map((pair) => pair.item));
}

export function chooseDateOrder<T extends { year: number; circa?: boolean }>(
  items: readonly T[], title: (item: T) => string,
): T[] {
  const ordered: T[] = [];
  const titles = new Set<string>();
  const tolerance = (item: T) => item.circa ? APPROXIMATE_YEAR_TOLERANCE : 0;
  for (const item of items) {
    const label = title(item);
    // Equal years or overlapping approximate years have no reliable strict order.
    if (titles.has(label) || ordered.some((previous) =>
      Math.abs(previous.year - item.year) <= tolerance(previous) + tolerance(item))) continue;
    ordered.push(item);
    titles.add(label);
    if (ordered.length >= 5) break;
  }
  return ordered.length >= 3 ? ordered.sort((a, b) => a.year - b.year) : [];
}
