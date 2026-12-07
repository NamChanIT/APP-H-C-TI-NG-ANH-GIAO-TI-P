import { SAMPLE_RATE } from './audio.mjs';

const FRAME_MS = 20;
const FRAME = SAMPLE_RATE * FRAME_MS / 1000;
const PAUSE_FRAMES = 500 / FRAME_MS;
const fillerPattern = /\b(?:u+m+|u+h+|e+r+m*|hmm+|you know|i mean)\b/gi;
const wordPattern = /[a-z0-9']+/gi;

// Measures one 16 kHz mono PCM WAV: time from first to last voiced frame and silent gaps of 0.5 s or more inside it.
export function measureSpeech(wav) {
  const samples = Math.floor((wav.length - 44) / 2);
  const frames = Math.floor(samples / FRAME);
  if (frames < 10) return null;
  const levels = new Float32Array(frames);
  for (let frame = 0; frame < frames; frame++) {
    let squares = 0;
    for (let i = 0; i < FRAME; i++) {
      const value = wav.readInt16LE(44 + (frame * FRAME + i) * 2) / 32768;
      squares += value * value;
    }
    levels[frame] = Math.sqrt(squares / FRAME);
  }
  const loud = Float32Array.from(levels).sort()[Math.floor(frames * 0.95)];
  const threshold = Math.max(0.008, loud * 0.15);
  let first = -1;
  let last = -1;
  let voicedFrames = 0;
  for (let frame = 0; frame < frames; frame++) {
    if (levels[frame] < threshold) continue;
    if (first < 0) first = frame;
    last = frame;
    voicedFrames++;
  }
  if (voicedFrames < 8) return null;
  let pauses = 0;
  let longestPauseMs = 0;
  let gap = 0;
  for (let frame = first; frame <= last; frame++) {
    if (levels[frame] >= threshold) {
      if (gap >= PAUSE_FRAMES) {
        pauses++;
        longestPauseMs = Math.max(longestPauseMs, gap * FRAME_MS);
      }
      gap = 0;
    } else {
      gap++;
    }
  }
  return { speechMs: (last - first + 1) * FRAME_MS, pauses, longestPauseMs };
}

export function validSpeechMetrics(value) {
  return !!value && typeof value === 'object' &&
    Number.isInteger(value.speechMs) && value.speechMs > 0 && value.speechMs <= 30000 &&
    Number.isInteger(value.pauses) && value.pauses >= 0 && value.pauses <= 60 &&
    Number.isInteger(value.longestPauseMs) && value.longestPauseMs >= 0 && value.longestPauseMs <= 30000;
}

function paceComment(wordsPerMinute, pausesPerMinute) {
  const pace = wordsPerMinute < 80 ? 'Your pace was quite slow. Try linking short phrases instead of pausing after each word.'
    : wordsPerMinute < 110 ? 'Your pace was steady. Aim to say familiar phrases in one breath.'
      : wordsPerMinute <= 170 ? 'Your pace was natural for conversation.'
        : 'You spoke quickly. Check that each word stays clear.';
  return pausesPerMinute > 8 ? `${pace} Long pauses were frequent. Fillers like "let me think" can hold your turn.` : pace;
}

// Summarises voice turns measured from audio. Returns null when there is too little speech to judge.
export function fluencySummary(turns) {
  let words = 0;
  let speechMs = 0;
  let pauses = 0;
  let longestPauseMs = 0;
  let fillers = 0;
  let count = 0;
  for (const { content, metrics } of turns) {
    if (!validSpeechMetrics(metrics)) continue;
    count++;
    words += content.match(wordPattern)?.length || 0;
    fillers += content.match(fillerPattern)?.length || 0;
    speechMs += metrics.speechMs;
    pauses += metrics.pauses;
    longestPauseMs = Math.max(longestPauseMs, metrics.longestPauseMs);
  }
  if (!count || speechMs < 5000 || words < 10) return null;
  const minutes = speechMs / 60000;
  const wordsPerMinute = Math.round(words / minutes);
  const pausesPerMinute = Math.round(pauses / minutes * 10) / 10;
  return {
    turns: count, words, speakingSeconds: Math.round(speechMs / 1000), wordsPerMinute, pausesPerMinute,
    longestPauseSeconds: Math.round(longestPauseMs / 100) / 10, fillers,
    comment: paceComment(wordsPerMinute, pausesPerMinute)
  };
}
