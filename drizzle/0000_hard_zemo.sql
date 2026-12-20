CREATE TABLE `attempts` (
	`id` text PRIMARY KEY NOT NULL,
	`player` text NOT NULL,
	`prior` text,
	`day` text NOT NULL,
	`issued` integer NOT NULL,
	`challenge` text NOT NULL,
	`result` text,
	`receipt` text,
	FOREIGN KEY (`player`) REFERENCES `players`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `attempts_prior_unique` ON `attempts` (`prior`);--> statement-breakpoint
CREATE INDEX `recent_attempts` ON `attempts` (`player`,`issued`);--> statement-breakpoint
CREATE TABLE `players` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`name` text NOT NULL,
	`name_key` text NOT NULL,
	`joined` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `players_email_unique` ON `players` (`email`);--> statement-breakpoint
CREATE UNIQUE INDEX `players_name_key_unique` ON `players` (`name_key`);--> statement-breakpoint
CREATE TABLE `standings` (
	`player` text NOT NULL,
	`period` text NOT NULL,
	`stage` integer NOT NULL,
	`score` integer NOT NULL,
	`level` integer NOT NULL,
	`accuracy` integer NOT NULL,
	`wpm` integer NOT NULL,
	`kills` integer NOT NULL,
	`cleared` integer NOT NULL,
	`earned` integer NOT NULL,
	PRIMARY KEY(`player`, `period`, `stage`),
	FOREIGN KEY (`player`) REFERENCES `players`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `by_board` ON `standings` (`period`,`stage`,`score`,`accuracy`,`wpm`,`earned`);