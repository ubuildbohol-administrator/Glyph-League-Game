import { integer, sqliteTable, text, uniqueIndex, index, primaryKey } from 'drizzle-orm/sqlite-core';

export const players = sqliteTable('players', {
  id: text().primaryKey(),
  email: text().notNull().unique(),
  name: text().notNull(),
  nameKey: text('name_key').notNull().unique(),
  joined: integer().notNull(),
});

// An issued match is consumed atomically with the corresponding records.
export const attempts = sqliteTable('attempts', {
  id: text().primaryKey(),
  player: text().notNull().references(() => players.id, {onDelete: 'cascade'}),
  prior: text().unique(),
  day: text().notNull(),
  issued: integer().notNull(),
  challenge: text().notNull(),
  result: text(),
  receipt: text(),
}, t => [index('recent_attempts').on(t.player,t.issued)]);

// One personal best per board per time window. Only selected statistics are sent to readers.
export const standings = sqliteTable('standings', {
  player: text().notNull().references(() => players.id, {onDelete: 'cascade'}),
  period: text().notNull(),
  stage: integer().notNull(),
  score: integer().notNull(),
  level: integer().notNull(),
  accuracy: integer().notNull(),
  wpm: integer().notNull(),
  kills: integer().notNull(),
  cleared: integer().notNull(),
  earned: integer().notNull(),
}, t => [
  primaryKey({columns:[t.player,t.period,t.stage]}),
  index('by_board').on(t.period,t.stage,t.score,t.accuracy,t.wpm,t.earned)
]);

// Profile pictures, stored inline as small JPEG or WebP data URLs.
export const profiles = sqliteTable('profiles', {
  player: text().primaryKey().references(() => players.id, {onDelete: 'cascade'}),
  avatar: text(),
  banner: text(),
  skin: integer().notNull().default(0),
});

export const profileCards = sqliteTable('profile_cards', {
  serial: integer().primaryKey({ autoIncrement: true }),
  player: text().notNull().unique().references(() => players.id, {onDelete: 'cascade'}),
  code: text().notNull().unique(),
});

// One-way friends lists (adding someone needs no acceptance).
export const friends = sqliteTable('friends', {
  player: text().notNull().references(() => players.id, {onDelete: 'cascade'}),
  friend: text().notNull().references(() => players.id, {onDelete: 'cascade'}),
  since: integer().notNull(),
}, t => [primaryKey({columns:[t.player,t.friend]})]);
