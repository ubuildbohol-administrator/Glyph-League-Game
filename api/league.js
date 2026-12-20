// Vercel function for /api/league. Same handling as the API branch of server/start.js.
// Static files are copied to dist/ by scripts/vercel-build.mjs.
import { openPostgres } from '../server/postgres.js';
import { localAuth, session } from '../server/local-auth.js';
import { league, report } from '../server/league.js';
import { requireThat } from '../server/verify.js';

// One connection pool per warm instance. Run supabase/schema.sql once in the SQL Editor.
let pool = null;
const database = () => pool ??= openPostgres(process.env.DATABASE_URL, false).catch(error => {
  pool = null;
  throw error;
});
async function handle(request) {
  try {
    const url = new URL(request.url);
    const origin = request.headers.get('origin');
    if (origin) requireThat(origin === url.origin, 'Invalid origin.', 403);
    const db = await database();
    const actor = await session(request, db);
    const op = url.searchParams.get('op');
    // Vercel sets x-forwarded-for to the real client address.
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
    if (['signup', 'login', 'logout'].includes(op)) return await localAuth(request, db, actor, ip, true);
    return await league(request, db, actor, {
      kind: 'portable'
    });
  } catch (error) {
    return report(error);
  }
}
export { handle as GET, handle as POST };
