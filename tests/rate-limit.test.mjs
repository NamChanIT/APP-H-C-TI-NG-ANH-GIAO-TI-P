import test from 'node:test';
import assert from 'node:assert/strict';
import { createRateLimit, takeAll } from '../lib/rate-limit.mjs';
import { createAuth } from '../lib/auth.mjs';
import { createStore } from '../lib/db.mjs';

test('rate limits slide, reset, and only record when every window allows', () => {
  let clock = 0;
  const now = () => clock;
  const short = createRateLimit({ limit: 2, windowMs: 1000, now });
  const long = createRateLimit({ limit: 3, windowMs: 10000, now });
  assert.equal(takeAll([short, long], 'a'), 0);
  assert.equal(takeAll([short, long], 'a'), 0);
  assert.equal(takeAll([short, long], 'a'), 1);
  assert.equal(takeAll([short, long], 'b'), 0);
  clock = 1001;
  assert.equal(takeAll([short, long], 'a'), 0);
  clock = 2002;
  assert.equal(takeAll([short, long], 'a'), 8);
  short.reset('a');
  assert.equal(short.retryAfter('a'), 0);
});

test('failed sign-ins lock only that email, and invite guesses are capped', async () => {
  const db = createStore(':memory:');
  try {
    let clock = 1_000_000;
    const auth = createAuth(db, { inviteCode: 'team-code', now: () => clock });
    const request = () => new Request('http://127.0.0.1:3000/api/auth/login', { method: 'POST' });
    const password = 'correct-password';
    assert.equal((await auth.handle(request(), 'register', { email: 'a@example.com', password, invite: 'team-code' })).status, 200);
    assert.equal((await auth.handle(request(), 'register', { email: 'b@example.com', password, invite: 'team-code' })).status, 200);
    for (let i = 0; i < 5; i++) {
      assert.equal((await auth.handle(request(), 'login', { email: 'a@example.com', password: 'wrong-password' })).status, 401);
    }
    const locked = await auth.handle(request(), 'login', { email: 'a@example.com', password });
    assert.equal(locked.status, 429);
    assert.ok(Number(locked.headers.get('retry-after')) > 0);
    assert.equal((await auth.handle(request(), 'login', { email: 'b@example.com', password })).status, 200);
    clock += 15 * 60000 + 1;
    assert.equal((await auth.handle(request(), 'login', { email: 'a@example.com', password })).status, 200);

    for (let i = 0; i < 20; i++) {
      clock += 10000;
      assert.equal((await auth.handle(request(), 'register', { email: `x${i}@example.com`, password, invite: 'guess' })).status, 403);
    }
    assert.equal((await auth.handle(request(), 'register', { email: 'c@example.com', password, invite: 'team-code' })).status, 429);
  } finally {
    db.close();
  }
});
