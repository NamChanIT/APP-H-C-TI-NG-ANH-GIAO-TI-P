import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { createTursoRemote, tursoHttpUrl } from '../lib/turso.mjs';
import { openPersistentStore } from '../lib/persistence.mjs';

const { DatabaseSync } = process.getBuiltinModule('node:sqlite');

// Answers Turso /v2/pipeline requests by running the SQL on an in-memory SQLite database.
function fakeTurso() {
  const db = new DatabaseSync(':memory:');
  const requests = [];
  const decode = arg => arg.type === 'integer' ? Number(arg.value)
    : arg.type === 'blob' ? Buffer.from(arg.base64, 'base64') : arg.type === 'null' ? null : arg.value;
  const encode = value => value === null ? { type: 'null' }
    : typeof value === 'number' ? { type: Number.isInteger(value) ? 'integer' : 'float', value: String(value) }
      : value instanceof Uint8Array ? { type: 'blob', base64: Buffer.from(value).toString('base64') } : { type: 'text', value };
  async function transport(url, init) {
    assert.equal(String(url), 'https://speakmate-demo.turso.io/v2/pipeline');
    assert.equal(init.headers.Authorization, 'Bearer test-token');
    const body = JSON.parse(init.body);
    requests.push(body);
    const results = body.requests.map(request => {
      if (request.type === 'close') return { type: 'ok', response: { type: 'close' } };
      try {
        const statement = db.prepare(request.stmt.sql);
        const args = request.stmt.args.map(decode);
        if (/^\s*SELECT/i.test(request.stmt.sql)) {
          const rows = statement.all(...args).map(row => Object.values(row).map(encode));
          return { type: 'ok', response: { type: 'execute', result: { cols: [], rows, affected_row_count: 0 } } };
        }
        const { changes } = statement.run(...args);
        return { type: 'ok', response: { type: 'execute', result: { cols: [], rows: [], affected_row_count: Number(changes) } } };
      } catch (error) {
        return { type: 'error', error: { message: error.message } };
      }
    });
    return Response.json({ baton: null, base_url: null, results });
  }
  return { db, transport, requests };
}

test('Turso URLs map to the HTTP pipeline endpoint', () => {
  assert.equal(String(tursoHttpUrl('libsql://speakmate-demo.turso.io')), 'https://speakmate-demo.turso.io/v2/pipeline');
  assert.equal(String(tursoHttpUrl(' https://speakmate-demo.turso.io/ ')), 'https://speakmate-demo.turso.io/v2/pipeline');
  assert.throws(() => tursoHttpUrl('https://example.com'), /Turso database URL/);
});

test('Turso backups restore in chunks, reject stale writers and clean old versions', async () => {
  const server = fakeTurso();
  const remote = createTursoRemote({
    url: 'libsql://speakmate-demo.turso.io', token: 'test-token', transport: server.transport, chunkBytes: 4096
  });
  const dir = await mkdtemp(join(tmpdir(), 'speakmate-turso-test-'));
  const key = randomBytes(32);
  const opened = [];
  const open = async file => {
    const result = await openPersistentStore({ path: join(dir, file), remote, key });
    opened.push(result.db);
    return result;
  };
  try {
    assert.equal(await remote.get(), null);
    const first = await open('first.sqlite');
    first.db.prepare('INSERT INTO users VALUES (?)').run('turso-learner');
    await first.persist();
    const parts = server.db.prepare('SELECT parts FROM speakmate_backup_head').get().parts;
    assert.ok(parts > 1, 'snapshot should span several chunks');
    assert.ok(server.requests.some(body => body.requests.filter(item => item.type === 'execute').length > 1));
    const stored = server.db.prepare('SELECT data FROM speakmate_backup_chunks').all().map(row => Buffer.from(row.data));
    assert.equal(Buffer.concat(stored).includes('turso-learner'), false);

    const second = await open('second.sqlite');
    assert.equal(second.db.prepare('SELECT id FROM users WHERE id=?').get('turso-learner').id, 'turso-learner');
    second.db.prepare('INSERT INTO users VALUES (?)').run('newer');
    await second.persist();
    first.db.prepare('INSERT INTO users VALUES (?)').run('stale');
    await assert.rejects(first.persist(), /changed by another instance/);
    assert.equal(server.db.prepare('SELECT count(DISTINCT version) AS count FROM speakmate_backup_chunks').get().count, 1);

    const third = await open('third.sqlite');
    assert.ok(third.db.prepare('SELECT id FROM users WHERE id=?').get('newer'));
    assert.equal(third.db.prepare('SELECT id FROM users WHERE id=?').get('stale'), undefined);

    server.db.prepare('DELETE FROM speakmate_backup_chunks WHERE part = 0').run();
    await assert.rejects(remote.get(), /incomplete/);
  } finally {
    for (const db of opened) db.close();
    await rm(dir, { recursive: true, force: true });
  }
});
