-- Glyph league tables for Supabase (Postgres). Safe to run more than once.
-- Paste into Supabase > SQL Editor > New query > Run. The server also runs it at startup.

create table if not exists players (
  id text primary key,
  email text not null unique,
  name text not null,
  name_key text not null unique,
  joined bigint not null
);

-- One row per server-issued match ticket. Rows older than an hour are pruned by the server.
create table if not exists attempts (
  id text primary key,
  player text not null references players(id) on delete cascade,
  prior text unique,
  day text not null,
  issued bigint not null,
  challenge text not null,
  result text,
  receipt text
);
create index if not exists recent_attempts on attempts (player, issued);

-- The leaderboards: one personal best per player, period ('all' or a UTC date) and stage (0 = run total, 1-3 = arenas).
create table if not exists standings (
  player text not null references players(id) on delete cascade,
  period text not null,
  stage integer not null,
  score integer not null,
  level integer not null,
  accuracy integer not null,
  wpm integer not null,
  kills integer not null,
  cleared integer not null,
  earned bigint not null,
  primary key (player, period, stage)
);
create index if not exists by_board on standings (period, stage, score desc, accuracy desc, wpm desc, earned);

-- Email-and-password sign-in for the Node server.
create table if not exists credentials (
  player text primary key references players(id) on delete cascade,
  salt text not null,
  derived text not null
);
create table if not exists sessions (
  token_hash text primary key,
  player text not null references players(id) on delete cascade,
  expires bigint not null
);
create index if not exists expired_sessions on sessions (expires);

-- Friend duels (unranked). One row per room; rows idle for two hours are pruned by the server.
create table if not exists duels (
  code text primary key,
  stage integer not null,
  seed bigint not null,
  round integer not null default 0,
  start_at bigint,
  a text not null,
  a_name text,
  a_ready integer not null default 0,
  a_events text not null default '',
  a_tick integer not null default 0,
  a_done integer not null default 0,
  a_score integer not null default 0,
  a_seen bigint,
  b text,
  b_name text,
  b_ready integer not null default 0,
  b_events text not null default '',
  b_tick integer not null default 0,
  b_done integer not null default 0,
  b_score integer not null default 0,
  b_seen bigint,
  updated bigint not null
);

-- Profile pictures and one-way friends lists.
create table if not exists profiles (
  player text primary key references players(id) on delete cascade,
  avatar text,
  banner text
);
create table if not exists friends (
  player text not null references players(id) on delete cascade,
  friend text not null references players(id) on delete cascade,
  since bigint not null,
  primary key (player, friend)
);

alter table profiles add column if not exists skin integer not null default 0 check (skin between 0 and 4);

create table if not exists profile_cards (
  serial bigint generated always as identity primary key,
  player text not null unique references players(id) on delete cascade,
  code text not null unique
);
alter table profile_cards enable row level security;

-- Only the game server (which connects as the database owner) may touch these tables.
-- With RLS on and no policies, Supabase's public anon/authenticated API keys can read nothing,
-- so emails, password hashes and session digests never leak through the REST API.
alter table players enable row level security;
alter table attempts enable row level security;
alter table standings enable row level security;
alter table credentials enable row level security;
alter table sessions enable row level security;
alter table duels enable row level security;
alter table profiles enable row level security;
alter table friends enable row level security;
