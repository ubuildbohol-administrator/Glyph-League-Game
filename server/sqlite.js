import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

// Portable implementation of the subset of D1 used in league.js.
function query(connection, sql, args = []) {
  const statement = connection.prepare(sql);
  return {
    bind: (...parameters) => query(connection, sql, parameters),
    first: () => statement.get(...args) || null,
    all: () => ({
      results: statement.all(...args)
    }),
    run: () => ({
      meta: statement.run(...args)
    })
  };
}
export function openDatabase(filename) {
  const db = new DatabaseSync(filename);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=4000;');
  db.exec('CREATE TABLE IF NOT EXISTS migrations (file TEXT PRIMARY KEY)');
  const paths = fileURLToPath(new URL('../drizzle/', import.meta.url));
  function batch(statements) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const results = statements.map(statement => statement.run());
      db.exec('COMMIT');
      return results;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  for (const file of readdirSync(paths).filter(name => name.endsWith('.sql')).sort()) {
    if (db.prepare('SELECT 1 FROM migrations WHERE file=?').get(file)) continue;
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(readFileSync(join(paths, file), 'utf8'));
      db.prepare('INSERT INTO migrations(file) VALUES (?)').run(file);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  db.exec(readFileSync(new URL('./local-auth.sql', import.meta.url), 'utf8'));
  return {
    prepare: sql => query(db, sql),
    batch,
    close: () => db.close()
  };
}
