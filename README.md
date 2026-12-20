# Glyph · Arcane Survival

[Play the public game](https://glyph-arcane-league.chummycookie8.chatgpt.site) · [Today's standings](https://glyph-arcane-league.chummycookie8.chatgpt.site/?board=0&period=today)

A word appears over each monster. Type its last letter and your mage attacks immediately. Break a guardian's charge by landing a hit before its ring fills. Defeat the guardian and stay alive for 60 seconds to advance.

## Play with friends on the public board

1. Send everyone the public game link above. Guests can practice at any speed and read the leaderboard.
2. Choose **Ranked run**, sign in with ChatGPT and register a public name. The hosted account supplies the email address. Pick an alias you're happy for other players to see.
3. Play the same daily Arcanist challenge. Ranked play starts in Moonlit Shrine. Choose a relic after each of the first two arenas.
4. Open **Leaderboard**. Pick a stage and a time period, then choose **Copy challenge link** to invite a friend to that board.

The public game uses a shared Cloudflare D1 database. This download also runs a separate league with its own accounts and SQLite standings. Players who want to compete together should use the same server.

## Run your own copy

Extract the entire folder first. Install [Node.js 24 or newer](https://nodejs.org/). All runtime dependencies ship with Node. The server creates its database automatically.

**Windows** — Double-click **Play_Glyph.bat**. The launcher starts the league on your computer and opens the game in your default browser. Keep the server window open while playing. Use Ctrl+C in that window to stop.

**Terminal** — From the extracted Glyph_League directory run the following command.

```sh
node server/start.js
```

Open [http://127.0.0.1:8055](http://127.0.0.1:8055). Use the server URL to load the game and its modules. For your own league, select **Sign in** and register with a display name, email address and a password of 12–128 characters. Returning players choose **Already registered? Sign in**. This edition has no email delivery, inbox verification or password recovery.

## Play

| Control | What it does |
| --- | --- |
| A–Z | Start an enemy's word to target it. Finish the word to strike. An incorrect letter keeps the correct prefix and breaks your streak. |
| Backspace / Space | Remove a letter / release the target. |
| 1 or **chain** | Lightning jumps to the three nearest targets. |
| 2 or **frost** | Freeze the wave for three seconds. |
| 3 or **gale** | Push the enemies away. |
| 4 or **ward** | Spend 10 charge to repel enemies for six seconds. |
| 5 or **nova** | Spend 10 charge to deal two damage to every foe and knock survivors back. |
| Escape / F2 | Pause or resume / toggle audio. |
| 1–3 or arrow keys, then Enter | Select a relic and continue after clearing an arena. |

A keyboard gives you the largest play area. Touch devices have a built-in keyboard and spell buttons. The first letters C, F, G, W and N belong to spells. Use a number to cast a spell while typing. If a hit changes your target's word, start the new word from its first letter.

| Arena | Ranked guardian | Health | Typical guardian word length |
| --- | --- | ---: | ---: |
| Moonlit Shrine | Crystal Titan | 4 | 8–9 |
| Ember Citadel | Ash Knight | 6 | 10–11 |
| Astral Eclipse | Eclipse King | 9 | 12–13 |

A full charge ring costs two health unless you are protected. A direct hit resets the ring. Use **Practice** to start at any stage on Apprentice, Arcanist or Archmage. Use **Settings** for music, sound effects, reduced motion or full screen.

## Scoring

- A clean attack scores 13 points per letter. A corrected attack scores 8. Every five consecutive clean attacks raises the kill multiplier by 0.25, up to 2×.
- Each kill normally grants one charge. Every tenth kill in a stage restores one health, up to your maximum. A clear awards 1,000 points plus 50 per remaining health.
- WPM counts letters in completed enemy words, divided by five and then by elapsed minutes. Accuracy measures accepted letters divided by letters attempted. Shortcuts do not inflate WPM.
- Complete an enemy word to qualify. A loss can earn a position, but only a clear unlocks the next arena. A check mark records a clear. Overall scores accumulate within one run. A lower retry never overwrites a better score.
- Ties use accuracy, then WPM, then the earliest finish. Daily boards reset at 00:00 UTC, or 8 AM in the Philippines. A run keeps the date on which it started.
- Pausing or leaving the game tab converts the current ranked attempt to practice. Previously saved scores remain. A connection problem may show **Retry save**. Retry promptly while the match ticket is valid.

## What to edit

| Path | Contents |
| --- | --- |
| engine/catalog.js | Guardians, waves, timing, spells, relics and difficulty |
| engine/words.js | The 1,248-word dictionary and target selection |
| engine/simulation.js and engine/match.js | Combat, score, fixed-step clock and progression |
| client/animations/ | Moving masonry and water, lava, meteor trails, guardian effects, attacks and particles |
| client/paint.js, interface.js and screens.js | Canvas drawing, sprites, HUD, introductions and results |
| client/audio.js | Music and spell sounds synthesized in the browser |
| client/lobby.js, icons.js and public/styles/game.css | Menus, registration, keyboard and leaderboard |
| client/main.js, boot.js and api.js | Game loop, input, screen changes and server requests |
| server/league.js and verify.js | Shared rankings, score replay, match tickets and API |
| server/start.js, sqlite.js and local-auth.js | Standalone server, persistence, passwords and sessions |
| drizzle/ and server/local-auth.sql | SQL migrations and portable authentication tables |
| illustrations/ | Master PNGs, character sheets and 12 transparent sprite exports |
| public/art/ and public/fonts/ | Optimized runtime images and embedded fonts |
| docs/ | Hosting notes and database behavior |
| tests/ | Simulation, leaderboard, privacy and local login tests |

Run `npm test` in the extracted folder. Tests use temporary databases. Keep rule changes in the shared engine so the browser and server calculate the same result. Increment PROTOCOL in engine/match.js for incompatible scoring or timing changes.

For art changes, edit the PNG masters in illustrations/menu, illustrations/arenas or illustrations/characters. Preserve each atlas rectangle in client/paint.js. Run `npm run art` with ImageMagick installed to export runtime WebP files and separate sprites. The sprite files are individual exports. To change a character in the game, update its master sheet before exporting. The Titan uses the golem art with a separate animated crystal crown. License notices for Jost and Cormorant Garamond are in licenses/.
