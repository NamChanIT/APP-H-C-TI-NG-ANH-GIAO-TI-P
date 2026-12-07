import test from 'node:test';
import assert from 'node:assert/strict';
import { bestVoice, usableVoices } from '../app/voices.js';

const voice = (name, lang) => ({ name, lang });
const mac = [
  voice('Albert', 'en-US'), voice('Bad News', 'en-US'), voice('Daniel', 'en-GB'), voice('Eddy (English (UK))', 'en-GB'),
  voice('Karen', 'en-AU'), voice('Samantha', 'en-US'), voice('Google US English', 'en-US'),
  voice('Google UK English Female', 'en-GB'), voice('Google UK English Male', 'en-GB'), voice('Thomas', 'fr-FR')
];

test('robotic and non-English voices are hidden', () => {
  assert.deepEqual(usableVoices(mac).map(item => item.name),
    ['Daniel', 'Karen', 'Samantha', 'Google US English', 'Google UK English Female', 'Google UK English Male']);
});

test('each character gets a natural voice matching accent and gender', () => {
  assert.equal(bestVoice(mac, 'en-GB', 'female').name, 'Google UK English Female');
  assert.equal(bestVoice(mac, 'en-GB', 'male').name, 'Google UK English Male');
  assert.equal(bestVoice(mac, 'en-US', 'female').name, 'Google US English');
  assert.equal(bestVoice(mac, 'en-AU', 'female').name, 'Karen');
  const offline = mac.filter(item => !item.name.startsWith('Google'));
  assert.ok(['Karen', 'Samantha'].includes(bestVoice(offline, 'en-GB', 'female').name));
  assert.equal(bestVoice(offline, 'en-US', 'male').name, 'Daniel');
  assert.equal(bestVoice([...offline, voice('Ava (Premium)', 'en-US')], 'en-GB', 'female').name, 'Ava (Premium)');
  assert.equal(bestVoice([voice('Albert', 'en-US')], 'en-US', 'male'), null);
});
