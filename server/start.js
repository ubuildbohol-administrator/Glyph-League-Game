// Portable build: node server/start.js. Only public client files are served.
import { createServer } from 'node:http';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { openDatabase } from './sqlite.js';
import { localAuth, session } from './local-auth.js';
import { league, json, report } from './league.js';
import { requireThat } from './verify.js';
const root = fileURLToPath(new URL('../', import.meta.url));
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.css': 'text/css; charset=utf-8',
  '.mp4': 'video/mp4'
};
const staticFile = async path => {
  const file = path === '/' ? 'index.html' : path.slice(1);
  if (!/^(?:index\.html|favicon\.svg|(?:client|engine|art|styles|fonts|trailer)\/[a-zA-Z0-9_\/-]+\.(?:js|css|svg|png|webp|ttf|html|mp4))$/.test(file)) return new Response('Not found', {
    status: 404
  });
  const base = file === 'index.html' ? join(root, 'portable') : /^(client|engine)\//.test(file) ? root : join(root, 'public');
  try {
    return new Response(await readFile(join(base, file)), {
      headers: {
        'Content-Type': mime[extname(file)],
        'Cache-Control': 'no-cache'
      }
    });
  } catch {
    return new Response('Not found', {
      status: 404
    });
  }
};
export function portable(db, origin = '') {
  const https = origin.startsWith('https://');
  return createServer(async (req, res) => {
    let answer;
    try {
      const base = origin || 'http://' + req.headers.host;
      const url = new URL(req.url, base);
      requireThat(url.origin === base, 'Invalid origin.', 403);
      if (url.pathname === '/api/league') {
        if (req.headers.origin) requireThat(req.headers.origin === base, 'Invalid origin.', 403);
        const request = new Request(url, {
          method: req.method,
          headers: req.headers,
          ...(req.method === 'POST' ? {
            body: Readable.toWeb(req),
            duplex: 'half'
          } : {})
        });
        const actor = await session(request, db);
        const action = url.searchParams.get('op');
        answer = ['signup', 'login', 'logout'].includes(action) ? await localAuth(request, db, actor, req.socket.remoteAddress, https) : await league(request, db, actor, {
          kind: 'portable'
        });
      } else answer = req.method === 'GET' || req.method === 'HEAD' ? await staticFile(url.pathname) : json({
        error: 'Not allowed.'
      }, 405);
    } catch (err) {
      answer = report(err);
    }
    res.writeHead(answer.status, {
      'Content-Security-Policy': "default-src 'self'; base-uri 'none'; script-src 'self'; object-src 'none'; frame-ancestors 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'",
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      ...Object.fromEntries(answer.headers)
    });
    res.end(req.method === 'HEAD' ? undefined : Buffer.from(await answer.arrayBuffer()));
  });
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const port = Number(process.env.PORT || 8055),
    host = process.env.HOST || '127.0.0.1';
  let db;
  if (process.env.DATABASE_URL) {
    // Supabase or any Postgres. Loaded only here so local SQLite play needs no npm install.
    const { openPostgres } = await import('./postgres.js');
    db = await openPostgres(process.env.DATABASE_URL);
  } else {
    const path = resolve(process.env.GLYPH_DATA || join(root, 'data'));
    await mkdir(path, {
      recursive: true
    });
    db = openDatabase(join(path, 'glyph.sqlite'));
  }
  const base = process.env.PUBLIC_ORIGIN ? new URL(process.env.PUBLIC_ORIGIN).origin : '';
  portable(db, base).listen(port, host, () => console.log('Glyph is ready at ' + (base || 'http://' + host + ':' + port)));
}
