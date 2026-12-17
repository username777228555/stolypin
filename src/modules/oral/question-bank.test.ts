import assert from 'node:assert/strict';
import test from 'node:test';
import { findOralQuestionBank, ORAL_QUESTION_BANKS } from './question-bank';
import { ORAL_TOPICS } from './topics';

test('each published oral topic has its own six independently selectable practice questions', () => {
  assert.deepEqual(ORAL_QUESTION_BANKS.map((bank) => bank.topicId).sort(), ORAL_TOPICS.map((topic) => topic.id).sort());
  assert.equal(findOralQuestionBank('unknown'), undefined);
  for (const topic of ORAL_TOPICS) {
    const bank = findOralQuestionBank(topic.id)!;
    assert.equal(bank.questions.length, 6);
    assert.equal(new Set(bank.questions.map((q) => q.id)).size, 6);
    assert.equal(new Set(bank.questions.map((q) => q.skill)).size, 6);
    assert.ok(bank.sourceUrl.startsWith('https:'));
    assert.equal(topic.discussion.length, 2);
    for (const { question, clue, thesis, evidence, limit } of bank.questions) {
      assert.ok([question, clue, thesis, evidence, limit].every((part) => part.trim().length > 20));
      assert.ok(!topic.discussion.some((scored) => scored.question === question));
    }
  }
});
