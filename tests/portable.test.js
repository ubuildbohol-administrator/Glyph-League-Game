// Exercise HTTP and cookie handling with an ephemeral, loopback-only test server.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { portable } from '../server/start.js';
import { openDatabase } from '../server/sqlite.js';
test('The portable server persists accounts, enforces logout and serves only the client', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'glyph-test-'));
  const path = join(dir, 'test.sqlite');
  let db, server, base;
  async function boot() {
    db = openDatabase(path);
    server = portable(db);
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    base = 'http://127.0.0.1:' + server.address().port;
  }
  async function stop() {
    await new Promise(resolve => server.close(resolve));
    db.close();
  }
  await boot();
  t.after(async () => {
    await stop();
    await rm(dir, {
      recursive: true,
      force: true
    });
  });
  const pathStatus = async path => {
    const response = await fetch(base + path);
    await response.arrayBuffer();
    return response.status;
  };
  for (const path of ['/', '/art/menu/title.webp', '/styles/game.css', '/client/boot.js', '/engine/words.js', '/favicon.svg']) {
    assert.equal(await pathStatus(path), 200, path);
  }
  for (const path of ['/server/start.js', '/data/glyph.sqlite', '/drizzle/0000_hard_zemo.sql']) {
    assert.equal(await pathStatus(path), 404, path);
  }
  let cookie = '';
  async function request(op, body, expected = 200) {
    const r = await fetch(base + '/api/league?op=' + op, {
      method: body ? 'POST' : 'GET',
      body: body ? JSON.stringify(body) : undefined,
      headers: {
        cookie,
        origin: base,
        'content-type': 'application/json',
        'x-glyph-client': '1'
      }
    });
    const data = await r.json();
    assert.equal(r.status, expected, data.error || op);
    if (op === 'signup' && r.ok) {
      const header = r.headers.get('set-cookie');
      assert.match(header, /HttpOnly/);
      cookie = header.split(';')[0];
    }
    return data;
  }
  const account = {
    email: 'player@example.test',
    name: 'Stargazer',
    password: randomUUID()
  };
  await request('signup', account, 201);
  assert.equal((await request('me')).profile.name, account.name);
  const row = db.prepare('SELECT * FROM credentials').first();
  assert.ok(row.salt && row.derived && !JSON.stringify(row).includes(account.password));
  await stop();
  await boot();
  assert.equal((await request('me')).profile.name, account.name);
  await request('logout', {});
  assert.equal((await request('me')).profile, null);
  await request('login', {
    ...account,
    password: randomUUID()
  }, 401);
  assert.equal((await request('login', account)).name, account.name);
  await request('signup', {
    ...account,
    name: 'Orion'
  }, 409);
});
