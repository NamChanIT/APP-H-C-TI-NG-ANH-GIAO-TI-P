import { randomBytes } from 'node:crypto';

// Stores the encrypted snapshot in a Turso database over its HTTP API, with the same get/put contract
// as the R2 remote. A snapshot is written as chunk rows under a new version, then a compare-and-swap on
// the head row publishes it, so readers never see a half-written snapshot and a concurrent writer is detected.

const CHUNK_BYTES = 512 * 1024;
const REQUEST_BYTES = 2 * 1024 * 1024;
const schema = [
  'CREATE TABLE IF NOT EXISTS speakmate_backup_head (name TEXT PRIMARY KEY, version INTEGER NOT NULL, parts INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS speakmate_backup_chunks (name TEXT NOT NULL, version INTEGER NOT NULL, part INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY (name, version, part))'
];

const text = value => ({ type: 'text', value });
const integer = value => ({ type: 'integer', value: String(value) });
const blob = bytes => ({ type: 'blob', base64: Buffer.from(bytes).toString('base64') });

export function tursoHttpUrl(databaseUrl) {
  const url = new URL(databaseUrl.trim().replace(/^(libsql|turso):\/\//, 'https://'));
  if (url.protocol !== 'https:' || !url.hostname.endsWith('.turso.io')) {
    throw new Error('SPEAKMATE_TURSO_URL must be a libsql:// or https:// Turso database URL.');
  }
  return new URL('/v2/pipeline', url.origin);
}

export function createTursoRemote({ url, token, name = 'speakmate', transport = fetch, chunkBytes = CHUNK_BYTES }) {
  const endpoint = tursoHttpUrl(url);
  let ready;

  async function pipeline(statements) {
    const response = await transport(endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requests: [...statements.map(([sql, args = []]) => ({ type: 'execute', stmt: { sql, args } })), { type: 'close' }]
      }),
      signal: AbortSignal.timeout(20000)
    });
    if (!response.ok) throw new Error(`Turso returned HTTP ${response.status}`);
    const { results } = await response.json();
    return statements.map((_, index) => {
      const entry = results?.[index];
      if (entry?.type !== 'ok') throw new Error(`Turso statement failed: ${entry?.error?.message || 'no result'}`);
      return entry.response.result;
    });
  }

  function ensureSchema() {
    ready ??= pipeline(schema.map(sql => [sql])).catch(error => {
      ready = undefined;
      throw error;
    });
    return ready;
  }

  return {
    async get() {
      await ensureSchema();
      const [result] = await pipeline([[
        `SELECT h.version, h.parts, c.data FROM speakmate_backup_head h
         JOIN speakmate_backup_chunks c ON c.name = h.name AND c.version = h.version
         WHERE h.name = ? ORDER BY c.part`, [text(name)]
      ]]);
      if (!result.rows.length) return null;
      const version = result.rows[0][0].value;
      const parts = Number(result.rows[0][1].value);
      if (result.rows.length !== parts) throw new Error('Turso backup is incomplete.');
      return { bytes: Buffer.concat(result.rows.map(row => Buffer.from(row[2].base64, 'base64'))), etag: version };
    },

    async put(bytes, etag) {
      await ensureSchema();
      const version = randomBytes(6).readUIntBE(0, 6);
      const chunks = [];
      for (let start = 0; start < bytes.length || !chunks.length; start += chunkBytes) chunks.push(bytes.subarray(start, start + chunkBytes));
      // Several chunks share one HTTP request, keeping each request near 2 MB.
      const perRequest = Math.max(1, Math.floor(REQUEST_BYTES / chunkBytes));
      for (let first = 0; first < chunks.length; first += perRequest) {
        await pipeline(chunks.slice(first, first + perRequest).map((chunk, offset) => [
          'INSERT INTO speakmate_backup_chunks (name, version, part, data) VALUES (?, ?, ?, ?)',
          [text(name), integer(version), integer(first + offset), blob(chunk)]
        ]));
      }
      const [swap] = await pipeline([etag
        ? ['UPDATE speakmate_backup_head SET version = ?, parts = ? WHERE name = ? AND version = ?',
          [integer(version), integer(chunks.length), text(name), integer(etag)]]
        : ['INSERT INTO speakmate_backup_head (name, version, parts) VALUES (?, ?, ?) ON CONFLICT(name) DO NOTHING',
          [text(name), integer(version), integer(chunks.length)]]]);
      if (swap.affected_row_count !== 1) {
        await pipeline([['DELETE FROM speakmate_backup_chunks WHERE name = ? AND version = ?', [text(name), integer(version)]]]).catch(() => {});
        throw new Error('The Turso backup was changed by another instance.');
      }
      // Remove older versions and chunks left by interrupted writes. A failure here only wastes storage.
      await pipeline([['DELETE FROM speakmate_backup_chunks WHERE name = ? AND version <> ?', [text(name), integer(version)]]]).catch(() => {});
      return String(version);
    }
  };
}
