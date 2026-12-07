// Sliding-window counter kept in memory. Counts reset when the server restarts, which suits a single small instance.
export function createRateLimit({ limit, windowMs, now = Date.now }) {
  const hits = new Map();

  function recent(key) {
    const cutoff = now() - windowMs;
    const list = (hits.get(key) || []).filter(time => time > cutoff);
    if (list.length) hits.set(key, list);
    else hits.delete(key);
    return list;
  }

  function prune() {
    if (hits.size < 1000) return;
    for (const key of [...hits.keys()]) recent(key);
  }

  return {
    // Seconds until the key may try again, or 0 when it is under the limit.
    retryAfter(key) {
      const list = recent(key);
      return list.length < limit ? 0 : Math.max(1, Math.ceil((list[0] + windowMs - now()) / 1000));
    },
    hit(key) {
      prune();
      hits.set(key, [...recent(key), now()]);
    },
    reset(key) {
      hits.delete(key);
    }
  };
}

// Checks every limit before recording, so a request refused by one window does not use up the others.
export function takeAll(limits, key) {
  const wait = Math.max(...limits.map(limit => limit.retryAfter(key)));
  if (!wait) for (const limit of limits) limit.hit(key);
  return wait;
}

export const waitText = seconds => seconds < 90 ? `${seconds} seconds` : `${Math.ceil(seconds / 60)} minutes`;
