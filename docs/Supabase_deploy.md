# Deploy with Supabase leaderboards

Supabase stores the players, sessions and leaderboards. It does not run Node servers, so the game server runs on a Node host. These steps use Render. Railway and Fly.io work the same way.

## 1. Create the database

1. Create a project at [supabase.com](https://supabase.com). Save the database password.
2. Open **SQL Editor → New query**, paste all of `supabase/schema.sql` and choose **Run**. It creates `players`, `attempts`, `standings`, `credentials` and `sessions` and turns on row level security. The script is safe to run again. The server also runs it at startup.
3. Choose **Connect** at the top of the dashboard and copy the **Transaction pooler** URI (port 6543). Replace `[YOUR-PASSWORD]` with the database password. This is your `DATABASE_URL`. Use the pooler because many hosts, including Render, have no IPv6 for the direct connection.

Keep `DATABASE_URL` secret. It grants full access to every table. Never put it in client code or commit it. `.env*` files are already in `.gitignore`.

## 2. Put the code on GitHub

Create a private repository and push the whole Glyph_League folder, including `package.json` and `package-lock.json`. `data/` and `node_modules/` are ignored.

## 3. Run the server on Render

1. In [render.com](https://render.com) choose **New → Web Service** and connect the repository.
2. Set **Build command** to `npm install` and **Start command** to `node server/start.js`.
3. Add these environment variables.

| Variable | Value |
| --- | --- |
| DATABASE_URL | The pooler URI from step 1 |
| HOST | 0.0.0.0 |
| PUBLIC_ORIGIN | Your service URL, such as https://glyph-league.onrender.com |
| NODE_VERSION | 24 |

Render sets `PORT` itself. Deploy, then wait for "Glyph is ready at …" in the logs.

4. Open the URL, select **Sign in**, register, and play a **Ranked run**. Your score appears in **Leaderboard** and in Supabase under **Table Editor → standings**.

Free Render services sleep when idle. The first visit after a pause takes about a minute.

## 3 (alternative). Run on Vercel

Vercel serves the game files from `dist/`, which `vercel.json` builds, and runs `api/league.js` as a function for `/api/league`. Run `supabase/schema.sql` in the SQL Editor first, because the function doesn't create tables.

1. In [vercel.com](https://vercel.com) choose **Add New → Project** and import the GitHub repository. Leave **Framework Preset** on **Other**. `vercel.json` already sets the build command and output folder.
2. Under **Environment Variables**, add `DATABASE_URL` with the Transaction pooler URI (port 6543). No other variables are needed.
3. Choose **Deploy**. Open the `…vercel.app` URL, register and play a ranked run.
4. In **Settings → Functions → Function Region**, choose the region nearest your Supabase project. For `eu-west-1` that's **Dublin (dub1)**; for Singapore it's **sin1**. Redeploy after changing it.

The sign-in rate limit is kept in memory, so on Vercel each warm function instance counts attempts separately. That's fine for a small league. For a big public launch, also turn on Vercel's Firewall rate limiting for `/api/league`.

## Read the leaderboards in Supabase

Run either query in the SQL Editor. Stage 0 is the run total. Stages 1–3 are the arenas.

```sql
-- Today's top 10 (UTC day), same order as the game.
select p.name, s.score, s.accuracy, s.wpm, s.level, s.cleared
from standings s join players p on p.id = s.player
where s.period = to_char(now() at time zone 'utc', 'YYYY-MM-DD') and s.stage = 0
order by s.score desc, s.accuracy desc, s.wpm desc, s.earned asc
limit 10;

-- All-time top 10.
select p.name, s.score, s.accuracy, s.wpm
from standings s join players p on p.id = s.player
where s.period = 'all' and s.stage = 0
order by s.score desc, s.accuracy desc, s.wpm desc, s.earned asc
limit 10;
```

Don't create a view or an RLS policy over these tables to publish the board. The `players` table holds email addresses. The game's `/api/league?op=board` endpoint already serves the public board without exposing them.

## Update the game

Push to GitHub. Render rebuilds and redeploys. When a change bumps `PROTOCOL` in `engine/match.js`, open browser tabs ask players to refresh before their next ranked run. Existing standings stay.
