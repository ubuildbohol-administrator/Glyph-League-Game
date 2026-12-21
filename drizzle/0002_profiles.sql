-- Profile pictures and one-way friends lists.
create table if not exists profiles (
  player text primary key references players(id) on delete cascade,
  avatar text,
  banner text
);
create table if not exists friends (
  player text not null references players(id) on delete cascade,
  friend text not null references players(id) on delete cascade,
  since integer not null,
  primary key (player, friend)
);
