import test from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLE_RATE } from '../lib/audio.mjs';
import { fluencySummary, measureSpeech } from '../lib/fluency.mjs';
import { reportTranscript } from '../lib/conversation-context.mjs';
import { createStore } from '../lib/db.mjs';
import { createService } from '../lib/service.mjs';

// Builds a 16 kHz mono WAV from [seconds, voiced] segments.
function wav(segments) {
  const total = segments.reduce((sum, [seconds]) => sum + Math.round(seconds * SAMPLE_RATE), 0);
  const buffer = Buffer.alloc(44 + total * 2);
  buffer.write('RIFF', 0, 'ascii');
  buffer.writeUInt32LE(buffer.length - 8, 4);
  buffer.write('WAVEfmt ', 8, 'ascii');
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36, 'ascii');
  buffer.writeUInt32LE(total * 2, 40);
  let index = 0;
  for (const [seconds, voiced] of segments) {
    for (let i = 0; i < Math.round(seconds * SAMPLE_RATE); i++, index++) {
      const value = voiced ? Math.round(Math.sin(index / 8) * 8000) : (index % 7) - 3;
      buffer.writeInt16LE(value, 44 + index * 2);
    }
  }
  return buffer;
}

test('measureSpeech trims edge silence and counts long inner pauses only', () => {
  const result = measureSpeech(wav([[0.3, false], [1, true], [0.2, false], [1, true], [0.8, false], [1, true], [0.8, false]]));
  assert.ok(Math.abs(result.speechMs - 4000) <= 40, result.speechMs);
  assert.equal(result.pauses, 1);
  assert.ok(Math.abs(result.longestPauseMs - 800) <= 40);
  assert.equal(measureSpeech(wav([[1, false]])), null);
});

test('fluencySummary reports pace, pauses and fillers, and needs enough speech', () => {
  const summary = fluencySummary([
    { content: 'Um, I usually take the bus to work because it is cheaper.', metrics: { speechMs: 5000, pauses: 1, longestPauseMs: 700 } },
    { content: 'I mean, driving in the city is really stressful for me.', metrics: { speechMs: 5000, pauses: 0, longestPauseMs: 0 } },
    { content: 'Ignored', metrics: { speechMs: -1, pauses: 0, longestPauseMs: 0 } }
  ]);
  assert.equal(summary.turns, 2);
  assert.equal(summary.words, 23);
  assert.equal(summary.wordsPerMinute, Math.round(23 / (10000 / 60000)));
  assert.equal(summary.pausesPerMinute, 6);
  assert.equal(summary.longestPauseSeconds, 0.7);
  assert.equal(summary.fillers, 2);
  assert.match(summary.comment, /natural/);
  assert.equal(fluencySummary([{ content: 'Hello there', metrics: { speechMs: 1000, pauses: 0, longestPauseMs: 0 } }]), null);
});

test('reportTranscript keeps early learner lines in long sessions', () => {
  const messages = [];
  for (let i = 0; i < 40; i++) {
    messages.push({ role: 'assistant', content: `Partner question ${i} `.repeat(30) });
    messages.push({ role: 'user', content: `Learner answer number ${i}.` });
  }
  const transcript = reportTranscript(messages, 3000);
  assert.ok(transcript.length <= 3000);
  assert.match(transcript, /Learner: Learner answer number 0\./);
  assert.match(transcript, /Learner: Learner answer number 39\./);
  assert.ok(transcript.split('\n')[0].startsWith('Learner: '));
});

test('voice turn metrics are stored and summarised in the report', async () => {
  const db = createStore(':memory:');
  try {
    const lines = ['I usually cook dinner at home on weekdays.', 'On weekends I like trying new restaurants with my friends.'];
    let assessed = '';
    const dispatch = createService(db, async (messages, structured) => {
      if (structured) {
        assessed = messages[1].content;
        return { dimensions: { grammar: { score: 4, comment: 'Accurate', evidence: lines[0] } }, corrections: [], strengths: [] };
      }
      return 'Nice. Tell me more.';
    });
    const { session } = (await dispatch('POST', ['sessions'], { character: 'emma', topic: 'free', mode: 'free' })).body;
    const turnPath = ['sessions', session.id, 'turn'];
    await dispatch('POST', turnPath, { turn: 'opening', source: 'opening' });
    await dispatch('POST', turnPath, { turn: 'one', source: 'voice', text: lines[0], speech: { speechMs: 3000, pauses: 0, longestPauseMs: 0 } });
    await dispatch('POST', turnPath, { turn: 'two', source: 'voice', text: lines[1], speech: { speechMs: 4000, pauses: 1, longestPauseMs: 900 } });
    await dispatch('POST', turnPath, { turn: 'three', source: 'typed', text: 'Typed answers have no timing.', speech: { speechMs: 9000, pauses: 0, longestPauseMs: 0 } });
    await dispatch('POST', ['sessions', session.id, 'finish'], { seconds: 30 });
    const { report } = (await dispatch('POST', ['sessions', session.id, 'assessment'])).body;
    assert.match(assessed, /Learner: I usually cook dinner/);
    assert.equal(report.fluency.turns, 2);
    assert.equal(report.fluency.speakingSeconds, 7);
    assert.equal(report.fluency.longestPauseSeconds, 0.9);
    const saved = (await dispatch('GET', ['sessions', session.id])).body.report;
    assert.equal(saved.fluency.words, report.fluency.words);
  } finally {
    db.close();
  }
});
