import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../lib/db.mjs';
import { createService } from '../lib/service.mjs';

async function finishedSession(chat) {
  const db = createStore(':memory:');
  const dispatch = createService(db, chat);
  const { session } = (await dispatch('POST', ['sessions'], { character: 'emma', topic: 'free', mode: 'free' })).body;
  await dispatch('POST', ['sessions', session.id, 'turn'], { turn: 'opening', source: 'opening' });
  await dispatch('POST', ['sessions', session.id, 'turn'], { turn: 'one', source: 'typed', text: 'I goes to work by bus.' });
  await dispatch('POST', ['sessions', session.id, 'finish'], { seconds: 10 });
  return { db, dispatch, id: session.id };
}

const report = {
  dimensions: { grammar: { score: 3, comment: 'Check verb forms', evidence: 'I goes to work' } },
  corrections: [{ original: 'I goes', corrected: 'I go', explanation: 'Use go with I.' }], strengths: []
};

test('assessment retries once after malformed JSON but not after a timeout', async () => {
  let calls = 0;
  const flaky = await finishedSession(async (_messages, structured) => {
    if (!structured) return 'Hello!';
    if (++calls === 1) throw new SyntaxError('Unexpected end of JSON input');
    return report;
  });
  try {
    assert.equal((await flaky.dispatch('POST', ['sessions', flaky.id, 'assessment'])).body.report.dimensions.grammar.score, 3);
    assert.equal(calls, 2);
  } finally {
    flaky.db.close();
  }

  let slowCalls = 0;
  const slow = await finishedSession(async (_messages, structured) => {
    if (!structured) return 'Hello!';
    slowCalls++;
    throw new DOMException('The operation timed out.', 'TimeoutError');
  });
  try {
    assert.match((await slow.dispatch('POST', ['sessions', slow.id, 'assessment'])).body.reportError, /unavailable/);
    assert.equal(slowCalls, 1);
  } finally {
    slow.db.close();
  }
});

test('history list sends scores only, and opening a session returns the full report', async () => {
  const { db, dispatch, id } = await finishedSession(async (_messages, structured) => structured ? report : 'Hello!');
  try {
    await dispatch('POST', ['sessions', id, 'assessment']);
    const [entry] = (await dispatch('GET', ['sessions'])).body;
    assert.deepEqual(entry.report, { dimensions: { grammar: { score: 3 } } });
    assert.equal((await dispatch('GET', ['sessions', id])).body.report.corrections[0].corrected, 'I go');
  } finally {
    db.close();
  }
});
