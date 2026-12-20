-- These two tables are exclusive to the portable server.
CREATE TABLE IF NOT EXISTS credentials (
  player TEXT PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  salt TEXT NOT NULL, derived TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  player TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS expired_sessions ON sessions(expires);
