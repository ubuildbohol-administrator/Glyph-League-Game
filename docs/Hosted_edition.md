# Operating a league

## Public game

The [public game](https://glyph-arcane-league.chummycookie8.chatgpt.site) uses the browser code in client/ and the gameplay code in engine/. Its hosted adapter lives in app/api/league/route.ts. It obtains a trusted signed-in identity from the host before calling server/league.js. The D1 database uses the DB binding and the migrations in drizzle/.

The app/ and db/ TypeScript files and drizzle.config.ts are reference source for the hosted integration. They require the original hosting environment, authentication gateway and build tooling. The runnable package here uses Node.js and SQLite. It avoids any dependency on the live site's account, build system, credentials or database. Do not trust arbitrary incoming identity headers on a self-hosted server.

## Your own server

The standalone edition starts with an empty database. By default it listens on the local computer and creates data/glyph.sqlite. Keep the data directory private and writable. Each instance maintains its own leaderboard. To compete together from several computers, open the same server address on each device.

For a separate internet-facing instance, run one Node.js process behind an HTTPS reverse proxy. Bind Node to loopback on the proxy host. Set PUBLIC_ORIGIN to your actual HTTPS origin so requests are checked against the public address and session cookies carry the Secure attribute. Use persistent storage. Forward the original Host and Origin and limit requests at the proxy. Configure backups and a recovery process before accepting real players. The included email-and-password server is suited to a small group. It has no inbox verification, account recovery or moderation console.

| Variable | Default | Meaning |
| --- | --- | --- |
| HOST | 127.0.0.1 | Address on which the Node process listens |
| PORT | 8055 | HTTP port |
| GLYPH_DATA | data/ in the game folder | Persistent SQLite database directory |
| PUBLIC_ORIGIN | unset | Canonical scheme and host, including a custom port when needed |
| DATABASE_URL | unset | Postgres or Supabase connection string. When set, the server uses it instead of SQLite. Run `npm install` first. See Supabase_deploy.md |

Start from the terminal when using those settings. The Windows launcher always selects local play. For a consistent backup, stop the local server before copying its whole data directory. To restore, use the saved data directory while the server is stopped. Keep backups access-controlled because they include personal information.

## Database and validation

- players stores the unique public name, normalized name, account ID, email and join time. Only the current signed-in player can retrieve their account email through the game.
- attempts stores server-issued challenges, timestamps, prior stage references and verified results. The server consumes a ticket once and can return its receipt again if a response was lost. New challenges incrementally prune attempts older than an hour.
- standings holds one personal best per period and stage. Stage 0 is the current run total. Stages 1 through 3 are individual arena results. The daily period uses a UTC date and the lifetime period uses all.
- Local credentials use individual salts and scrypt. Session cookies are HttpOnly and SameSite Strict. The database keeps a digest of each session token. Sessions expire after seven days or on sign-out.
- Ranked play sends timed in-game actions for replay. The server discards the input sequence after scoring. It checks the match clock, legal actions, human typing limits (20 keys in any second, 150 in any ten seconds, no repeated sub-100 ms reactions to a new word), ticket ownership and carry-over between arenas. The leaderboard returns chosen names and game statistics. Practice uses no score submission.
- Replay checks prevent a client from simply choosing a score. They cannot establish that a human typed every key. For a prize event, add supervised finals or manual review of top scores.
