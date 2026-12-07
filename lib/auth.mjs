import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { createRateLimit, waitText } from './rate-limit.mjs';

const derive = promisify(scrypt);
const cookieName = 'speakmate_session';
const lifetime = 7 * 24 * 60 * 60;
const secret = value => createHash('sha256').update(value).digest('hex');
const tokenFrom = request => request.headers.get('cookie')?.match(/(?:^|;\s*)speakmate_session=([a-f0-9]{64})(?:;|$)/)?.[1];
const cookie = (value, age, secure) => `${cookieName}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${secure ? '; Secure' : ''}`;
const response = (body, status = 200, sessionCookie) => Response.json(body, {
  status, headers: { 'Cache-Control': 'no-store', ...(sessionCookie && { 'Set-Cookie': sessionCookie }) }
});
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const message = (error, status) => response({ error }, status);
const limited = (error, seconds) => Response.json({ error }, {
  status: 429, headers: { 'Cache-Control': 'no-store', 'Retry-After': String(seconds) }
});

export function createAuth(db, { secure = false, inviteCode, cloudSpeech = false, now = Date.now } = {}) {
  // Failed sign-ins are counted per email, so guessing one account does not block everyone else.
  const loginFailures = createRateLimit({ limit: 5, windowMs: 15 * 60000, now });
  // Wrong invite codes are counted across the whole server, because a guesser can change email freely.
  const inviteFailures = createRateLimit({ limit: 20, windowMs: 60 * 60000, now });
  const lookup = db.prepare('SELECT user_id, email, password_hash FROM accounts WHERE email=?');
  const session = db.prepare(`SELECT a.user_id AS id, a.email FROM login_sessions t
    JOIN accounts a ON a.user_id=t.user_id WHERE t.token_hash=? AND t.expires_at>?`);
  const insertSession = db.prepare('INSERT INTO login_sessions VALUES (?, ?, ?)');
  const deleteSession = db.prepare('DELETE FROM login_sessions WHERE token_hash=?');
  const cleanSessions = db.prepare('DELETE FROM login_sessions WHERE expires_at<=?');
  const addUser = db.prepare('INSERT INTO users(id) VALUES (?)');
  const addAccount = db.prepare('INSERT INTO accounts VALUES (?, ?, ?)');
  const dummySalt = randomBytes(16).toString('hex');
  let pending = 0;
  let attempts = 0;
  let windowUntil = 0;

  function current(request) {
    const token = tokenFrom(request);
    return token ? session.get(secret(token), Date.now()) || null : null;
  }

  function signedIn(request, account) {
    const previous = tokenFrom(request);
    if (previous) deleteSession.run(secret(previous));
    cleanSessions.run(Date.now());
    const token = randomBytes(32).toString('hex');
    insertSession.run(secret(token), account.id, Date.now() + lifetime * 1000);
    return response({ user: account }, 200, cookie(token, lifetime, secure));
  }

  async function handle(request, action, input) {
    if (action === 'me' && request.method === 'GET') return response({ user: current(request), inviteRequired: !!inviteCode, cloudSpeech });
    if (request.method !== 'POST') return message('Unknown account action.', 404);
    if (action === 'logout') {
      const token = tokenFrom(request);
      if (token) deleteSession.run(secret(token));
      return response({ user: null }, 200, cookie('', 0, secure));
    }
    if (!['register', 'login'].includes(action)) return message('Unknown account action.', 404);
    const email = typeof input?.email === 'string' ? input.email.trim().toLowerCase() : '';
    const password = typeof input?.password === 'string' ? input.password : '';
    if (email.length > 254 || !emailPattern.test(email) || password.length < 8 || password.length > 128) {
      return message('Enter a valid email and a password of 8–128 characters.', 400);
    }
    if (now() >= windowUntil) {
      attempts = 0;
      windowUntil = now() + 60000;
    }
    if (pending >= 2 || attempts >= 20) return message('Too many attempts. Try again shortly.', 429);
    attempts++;
    if (action === 'login') {
      const wait = loginFailures.retryAfter(email);
      if (wait) return limited(`Too many failed sign-ins for this email. Try again in ${waitText(wait)}.`, wait);
    }
    if (action === 'register' && inviteCode) {
      const wait = inviteFailures.retryAfter('invite');
      if (wait) return limited(`Too many incorrect invite codes. Try again in ${waitText(wait)}.`, wait);
      const provided = typeof input?.invite === 'string' ? input.invite.trim() : '';
      if (!timingSafeEqual(Buffer.from(secret(provided), 'hex'), Buffer.from(secret(inviteCode.trim()), 'hex'))) {
        inviteFailures.hit('invite');
        return message('The invite code is incorrect.', 403);
      }
    }
    pending++;
    try {
      const existing = lookup.get(email);
      if (action === 'login') {
        const [salt, hash] = existing?.password_hash.split(':') || [dummySalt, '00'.repeat(64)];
        const candidate = await derive(password, salt, 64);
        if (!timingSafeEqual(candidate, Buffer.from(hash, 'hex')) || !existing) {
          loginFailures.hit(email);
          return message('Email or password is incorrect.', 401);
        }
        loginFailures.reset(email);
        return signedIn(request, { id: existing.user_id, email: existing.email });
      }
      const salt = randomBytes(16).toString('hex');
      const hash = (await derive(password, salt, 64)).toString('hex');
      const id = randomUUID();
      db.exec('BEGIN IMMEDIATE');
      try {
        if (lookup.get(email)) {
          db.exec('ROLLBACK');
          return message('This email already has an account. Sign in instead.', 409);
        }
        addUser.run(id);
        addAccount.run(id, email, `${salt}:${hash}`);
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
      return signedIn(request, { id, email });
    } finally {
      pending--;
    }
  }
  return { current, handle };
}
