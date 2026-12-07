// Approximates mouth shape from the word being spoken: opening is 0–1, rounded marks o/u/w sounds.
export function speechShape(speech, now) {
  if (!speech?.active) return { opening: 0, rounded: false };
  const elapsed = Math.max(0, now - speech.at);
  const sequence = speech.word || '';
  const step = Math.max(58, 92 / (speech.rate || 1));
  const index = Math.floor(elapsed / step);
  const letter = sequence[index];
  const pulse = Math.sin(Math.PI * ((elapsed % step) / step));
  if (letter && /[bmp]/i.test(letter)) return { opening: 0.02 + pulse * 0.08, rounded: false };
  if (letter && /[aehiy]/i.test(letter)) return { opening: 0.42 + pulse * 0.49, rounded: false };
  if (letter && /[ouw]/i.test(letter)) return { opening: 0.31 + pulse * 0.43, rounded: true };
  const cadence = 0.5 + 0.5 * Math.sin(elapsed / 67) * Math.cos(elapsed / 167);
  const rest = 0.52 + 0.48 * Math.sin(elapsed / 345) ** 2;
  return { opening: (0.04 + cadence * 0.56) * rest, rounded: !letter && cadence > 0.68 };
}
