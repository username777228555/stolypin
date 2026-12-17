import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { validateContent } from './validate';

const image = 'data:image/webp;base64,UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAgA0JaQAA3AA/vv9UAA=';
const prefix = 'data:image/webp;base64,';
const manifest = { id: 'test-pack', title: 'Проверка', version: '1.0.0' };
function errors(data: object, disk = true) {
  return validateContent([], [{
    manifestFile: 'pack.json', manifest, fragments: [{ file: 'practice.json', data }],
    ...(disk ? { assetExists: (rel: string) => rel === 'fixtures/example.webp' } : {}),
  }]).issues.filter((i) => i.level === 'error');
}
function quiz(example: string) {
  return { quizzes: [{ id: 'q-validate', title: 'Тест', questions: [{
    type: 'open', prompt: 'Сделайте вывод из источника.', image: example, answer: 'Образец', criteria: ['Улика'],
  }] }] };
}
test('allows an authored quiz WebP or a known relative asset', () => {
  assert.deepEqual(errors(quiz(image)), []);
  assert.deepEqual(errors(quiz('fixtures/example.webp')), []);
});
test('rejects inline images with another MIME, malformed base64, or a broken WebP container', () => {
  const base64 = image.slice(prefix.length);
  const bytes = Buffer.from(base64, 'base64');
  const broken = Buffer.from(bytes);
  broken.writeUInt32LE(999, 4);
  const unsupported = Buffer.from(bytes);
  unsupported.write('VP8X', 12, 'ascii');
  for (const payload of [
    image.replace('image/webp', 'image/png'),
    prefix + 'not!base64',
    image.slice(0, -1), // missing canonical padding
    prefix + 'AA==',     // arbitrary bytes
    prefix + bytes.subarray(0, bytes.length - 2).toString('base64'),
    prefix + broken.toString('base64'),
    prefix + unsupported.toString('base64'),
  ]) {
    const [failure] = errors(quiz(payload));
    assert.equal(failure?.path, 'quizzes[0].questions[0].image');
    assert.match(failure!.message, /WebP/);
  }
});
test('enforces the actual byte limit even at the last allowed base64 length', () => {
  const tooBig = prefix + Buffer.alloc(128 * 1024 + 1).toString('base64');
  const [failure] = errors(quiz(tooBig));
  assert.equal(failure?.path, 'quizzes[0].questions[0].image');
  assert.match(failure!.message, /128 КиБ/);
});
test('continues disk asset validation outside quiz images and does not change installed-pack validation', () => {
  const [failure] = errors({ decks: [{ id: 'd-validate', title: 'Колода', cards: [{ id: 'card', front: 'Вопрос', back: 'Ответ', image }] }] });
  assert.equal(failure?.path, 'decks[0].cards[0].image');
  assert.match(failure!.message, /не найден/);
  assert.deepEqual(errors(quiz('data:image/png;base64,example'), false), []);
});
