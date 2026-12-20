// Supabase / Postgres implementation of the D1 subset used in league.js and local-auth.js.
// Used when DATABASE_URL is set. Requires `npm install` (the postgres package).
import postgres from 'postgres';
import { readFileSync } from 'node:fs';

// D1 and SQLite use ? placeholders; Postgres numbers them. No query here has a literal '?'.
const numbered = text => {
  let n = 0;
  return text.replace(/\?/g, () => '$' + ++n);
};
// Integers go as int8 so Postgres never guesses "text" for a bare parameter in INSERT ... SELECT.
const typed = args => args.map(a => Number.isSafeInteger(a) ? BigInt(a) : a);
const send = (sql, statement) => sql.unsafe(statement.text, typed(statement.args));
function query(sql, text, args = []) {
  const statement = {
    text,
    args,
    bind: (...parameters) => query(sql, text, parameters),
    first: async () => (await send(sql, statement))[0] || null,
    all: async () => ({
      results: [...await send(sql, statement)]
    }),
    run: async () => ({
      meta: {
        changes: (await send(sql, statement)).count
      }
    })
  };
  return statement;
}
// migrate=false skips the schema run, for serverless hosts where every cold start would repeat it.
export async function openPostgres(url, migrate = true) {
  const sql = postgres(url, {
    // prepare:false works with Supabase's transaction pooler (port 6543) as well as direct connections.
    prepare: false,
    max: 5,
    onnotice: () => {},
    // Millisecond timestamps, counts and positions fit safely in a JS number.
    types: {
      bigint: {
        to: 20,
        from: [20],
        serialize: String,
        parse: Number
      }
    }
  });
  if (migrate) await sql.unsafe(readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8'));
  return {
    prepare: text => query(sql, numbered(text)),
    batch: statements => sql.begin(async tx => {
      const results = [];
      for (const statement of statements) results.push({
        meta: {
          changes: (await send(tx, statement)).count
        }
      });
      return results;
    }),
    close: () => sql.end()
  };
}
