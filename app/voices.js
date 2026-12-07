// Ranks the browser's speech voices so each character gets the most natural English voice available.

// macOS novelty and Eloquence voices sound robotic, so they are never picked or listed.
const robotic = /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Wobble|Eddy|Flo|Fred|Good News|Grandma|Grandpa|Jester|Junior|Kathy|Organ|Superstar|Ralph|Reed|Rocko|Sandy|Shelley|Trinoids|Whisper|Zarvox)\b/i;
const female = /\b(Samantha|Karen|Moira|Tessa|Serena|Ava|Allison|Susan|Zoe|Kate|Victoria|Fiona|Veena|Nicky|Catherine|Aria|Jenny|Libby|Sonia|Natasha|Michelle|Emma|Ana|Female|US English)\b/i;
const male = /\b(Daniel|Alex|Tom|Evan|Nathan|Aaron|Rishi|Oliver|Arthur|Gordon|Lee|Guy|Ryan|Thomas|William|Christopher|Eric|Brian|Andrew|Male)\b/i;
const familiar = /\b(Samantha|Daniel|Karen|Moira|Tessa|Rishi|Serena|Ava|Allison|Susan|Tom|Alex|Evan|Zoe|Nathan)\b/;

export function usableVoices(voices) {
  return voices.filter(voice => voice.lang.startsWith('en') && !robotic.test(voice.name));
}

export function voiceScore(voice, accent, gender) {
  const name = voice.name;
  let score = 0;
  if (/Premium/i.test(name)) score += 100;
  else if (/Natural/i.test(name)) score += 95;
  else if (/Enhanced/i.test(name)) score += 80;
  else if (/^Google/.test(name)) score += 60;
  else if (familiar.test(name)) score += 40;
  if (voice.lang.replace('_', '-') === accent) score += 30;
  if (gender === 'female' ? female.test(name) && !male.test(name) : gender === 'male' && male.test(name) && !/Female/i.test(name)) score += 35;
  return score;
}

export function bestVoice(voices, accent, gender) {
  let best = null;
  let bestScore = -1;
  for (const voice of usableVoices(voices)) {
    const score = voiceScore(voice, accent, gender);
    if (score > bestScore) {
      best = voice;
      bestScore = score;
    }
  }
  return best;
}
