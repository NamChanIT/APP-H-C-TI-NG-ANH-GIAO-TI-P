const windowSize = 14;
const recallCue = /\b(my (?:name|favorite|favourite|team|goal)|i (?:live|work|study|love|prefer|want|plan|used to|am from)|next week|yesterday)\b/i;
const clip = (text, limit) => {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length <= limit ? clean : clean.slice(0, limit - 1).replace(/\s+\S*$/, '') + '…';
};

// Builds the assessment transcript from the whole session. Partner lines are clipped and dropped first,
// oldest first, so learner lines from the start of a long call still reach the assessor.
export function reportTranscript(messages, budget = 12000) {
  const lines = messages.map(({ role, content }) => ({
    learner: role === 'user',
    text: role === 'user' ? 'Learner: ' + content : 'Partner: ' + clip(content, 200)
  }));
  let size = lines.reduce((total, line) => total + line.text.length + 1, 0);
  for (const learner of [false, true]) {
    for (const line of lines) {
      if (size <= budget) break;
      if (line.learner !== learner || line.text === null) continue;
      size -= line.text.length + 1;
      line.text = null;
    }
  }
  return lines.filter(line => line.text !== null).map(line => line.text).join('\n');
}

export function conversationContext(messages) {
  const recent = messages.slice(-windowSize).map(({ role, content }) => ({ role, content }));
  const earlier = messages.slice(0, -windowSize);
  if (!earlier.length) return { recent, summary: '' };
  const remembered = earlier
    .map(({ role, content }, index) => ({
      index, role, content, priority: (role === 'user' ? 10 : 0) + (recallCue.test(content) ? 25 : 0) + index / earlier.length * 12
    }))
    .sort((a, b) => b.priority - a.priority)
    .slice(0, 5)
    .sort((a, b) => a.index - b.index)
    .map(({ role, content }) => (role === 'user' ? 'Learner: ' : 'Partner: ') + clip(content, 124));
  return { recent, summary: remembered.join('\n') };
}
