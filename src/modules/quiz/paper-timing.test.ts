import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { PackBundleSchema, type PackBundle, type Question } from '$lib/core/content/schema';
import {
  countdown, estimateTiming, organizerPaperTiming, paperMode, paperResultMeta,
  questionSetId, seedFromQuery, startQuizClock, variantPlan,
} from './paper-timing';

const short = (i: number): Question => ({ type: 'text', prompt: `Короткий ${i}`, answers: ['Ответ'] });
const open = (i: number): Question => ({ type: 'open', prompt: `Объясните ${i}`, answer: 'Объяснение', criteria: ['Названа причина'] });
test('preview caps, exact timing, restricted period and empty selection', () => {
  const full = [...Array.from({ length: 20 }, (_, i) => short(i)), ...Array.from({ length: 7 }, (_, i) => open(i))];
  const tiny = [short(30), short(31), open(30)];
  const quizzes = [{ period: 'c18', questions: full }, { period: 'c19', questions: tiny }];
  const a = variantPlan(quizzes, [], 52);
  assert.deepEqual([a.short, a.open, a.questions.length, a.timing.limitMs], [12, 4, 16, 29 * 60_000]);
  assert.equal(countdown(a.timing.limitMs), '29:00');
  const b = variantPlan(quizzes, ['c19'], 52);
  assert.deepEqual([b.short, b.open, b.questions.length, b.timing.limitMs], [2, 1, 3, 390_000]);
  assert.equal(countdown(b.timing.limitMs), '6:30');
  assert.deepEqual(variantPlan(quizzes, ['missing'], 52).questions, []);
  assert.equal(estimateTiming([]).limitMs, 0);
});

test('both mode buttons reuse the previewed question order; key changes invalidate it', () => {
  const original = [short(1), short(2), short(3), open(1)];
  const withOneQuiz = [{ period: 'c18', questions: original }];
  const a = variantPlan(withOneQuiz, ['c18'], 2026);
  const b = variantPlan(withOneQuiz, ['c18'], 2026);
  assert.deepEqual(a.questions, b.questions);
  assert.equal(a.stamp, b.stamp);
  assert.notEqual(a.stamp, questionSetId(a.questions.slice().reverse()));
  const changed = a.questions.map((q) => q.type === 'text' ? { ...q, answers: ['Другое'] } : q);
  assert.notEqual(a.stamp, questionSetId(changed));
  assert.equal(seedFromQuery('4294967295'), 4294967295);
  for (const invalid of ['', 'NaN', '4294967296', '-1', '12345678901']) assert.equal(seedFromQuery(invalid), undefined);
});

// Mirror the asset resolution in kb.svelte when an installed archive is loaded.
function installedQuiz(bundle: PackBundle) {
  const q = bundle.fragments[0]!.quizzes![0]!;
  return {
    ...q, pack: bundle.pack.id,
    questions: q.questions.map((x) => x.image?.startsWith('asset:')
      ? { ...x, image: bundle.assets?.[x.image.slice(6)] ?? x.image }
      : x),
  };
}
test('use the organizer only for the exact verified original; a partial tour retains its estimate', () => {
  for (const y of [2023, 2024, 2025, 2026]) {
    const id = `olymp-vp-${y}-final-11`;
    const bundle = PackBundleSchema.parse(JSON.parse(readFileSync(`olympiads/${id}.stolypin.json`, 'utf8')));
    const q = installedQuiz(bundle);
    const exact = organizerPaperTiming(q, bundle.pack.version);
    assert.equal(exact.basis, 'organizer', id);
    assert.equal(exact.limitMs, 7_200_000);
    assert.equal(exact.original?.complete, true);
    assert.match(exact.original?.sourceUrl ?? '', /^https:\/\/olymp\.hse\.ru/);
    const changed = { ...q, questions: [{ ...q.questions[0]!, prompt: 'Изменённый вопрос' }, ...q.questions.slice(1)] };
    assert.equal(organizerPaperTiming(changed, bundle.pack.version).basis, 'estimate');
    assert.equal(organizerPaperTiming(q, '9.0.0').basis, 'estimate');
    const withImage = q.questions.findIndex((x) => x.image);
    if (withImage >= 0) {
      const wrongImage = { ...q, questions: q.questions.map((x, i) => i === withImage ? { ...x, image: 'data:image/png;base64,QQ==' } : x) };
      assert.equal(organizerPaperTiming(wrongImage, bundle.pack.version).basis, 'estimate');
    }
  }
  const id = 'olymp-vsosh-2024-final-9-11';
  const p = PackBundleSchema.parse(JSON.parse(readFileSync(`olympiads/${id}.stolypin.json`, 'utf8')));
  const paper = installedQuiz(p);
  const partial = organizerPaperTiming(paper, p.pack.version);
  assert.equal(partial.original?.minutes, 180);
  assert.equal(partial.original?.complete, false);
  assert.deepEqual([partial.basis, partial.limitMs], ['estimate', estimateTiming(paper.questions).limitMs]);
});

test('wall time counts while callbacks and monotonic clock sleep; stale exposure and new score mode', () => {
  let wall = 800_000;
  let mono = 100;
  const c = startQuizClock(390_000, () => wall, () => mono);
  mono += 150;
  assert.equal(c.read().remaining, 389_850);
  wall += 389_999; // no callback while hidden
  assert.equal(c.read().expired, false);
  wall += 1;
  assert.deepEqual(c.read(), { elapsed: 390_000, remaining: 0, expired: true });
  wall -= 600_000;
  assert.equal(c.read().expired, true);
  assert.equal(countdown(7_200_000), '2:00:00');
  assert.equal(countdown(390_000 - 50), '6:30');
});

test('new timed and untimed results do not recategorize historical rows', () => {
  assert.equal(paperMode(undefined), 'legacy');
  assert.equal(paperMode({ variantMode: 'timed', timeLimitMs: 390_000 }), 'legacy');
  const timed = paperResultMeta(estimateTiming([short(1)]), true, 'stamp');
  assert.equal(paperMode(timed), 'timed');
  assert.equal(timed.timeLimitMs, 45_000);
  assert.equal(timed.timedOut, true);
  const free = paperResultMeta(undefined, false, 'stamp');
  assert.equal(paperMode(free), 'untimed');
  assert.ok(!('timeLimitMs' in free));
});
