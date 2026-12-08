# Infinity War ♾️

A production-grade anime card battle Telegram bot. Built with **TypeScript**, **Node.js 22**, **grammY**, **MySQL 8**, and **Kysely**, with a deterministic five-round battle model.

> **Infinity War** is feature-complete: a deterministic five-round battle engine, atomic finalization, permanent XP/levels/statistics, Elo-style competitive rating, paginated leaderboard, permanent match history, admin card editing, uploader management, a dynamic settings panel, an owner-only database reset, and player commands `/rank` and `/history`.

---

## Why this design

- **One match, one message.** Duel lobbies are created once and edited in place for acceptance, cancellation, and expiry. Quick-match status messages are also edited, never spammed.
- **No in-memory game state.** Matches, reservations, queues, upload wizards, admin flows, and update deduplication all live in MySQL.
- **Concurrency first.** Player reservations use a primary-key lock row; match acceptance locks the match row; card IDs come from a transactional counter. Simultaneous accepts produce exactly one winner.
- **Telegram data is never trusted for authorization.** Callback data carries only resource IDs. The acting Telegram user is resolved from the update and re-checked against roles, reservations, and match participation on the server.
- **Cards are catalog-only.** Players never own cards permanently. Matches use snapshotted deck rows and match-scoped assignment rows; unused shards and assignments never become a wallet or collection.
- **Random draft, deterministic battle.** Deck selection uses Node's cryptographically secure `randomInt`; combat is pure integer arithmetic with no random modifiers.
- **Finalization is one transaction.** Battle result, five round records, XP, profile statistics, rating history, match completion, and reservation release commit together. Telegram presentation happens afterward and can be retried safely.
- **Player UI is English; admin UI is Persian.** No reply keyboards are used anywhere.

---

## Architecture

```
src/
  app/               dependency container + health endpoint
  bot/               grammY wiring, middleware, handlers, rate limiting
    handlers/        start/player, duel, admin, upload, callback router
  config/            strict environment schema (Zod)
  database/
    migrations/      versioned schema + seed data
    client.ts        mysql2 pool + Kysely
    migrator.ts      Kysely migrator wrapper
    types.ts         strongly typed table map
  game/              match states, callback codec, notifier contract
  keyboards/         inline keyboards (English player / Persian admin / draft)
  services/          account, permissions, membership, cards, uploads,
                     matches, matchmaking, draft/auction, battle, ranking,
                     history, stats, update dedupe
  shared/            errors, logger, validation, HTML escaping, time
  telegram/          small Telegram API boundary (mockable)
  views/             message renderers, draft/auction panels, production notifier
  index.ts           startup, intervals, graceful shutdown
tests/
  unit/              pure logic tests
  integration/       real MySQL tests (disposable database)
  helpers/           fake Telegram API, fake notifier, test database harness
```

Dependency direction: handlers → services → database/Telegram abstractions. Views are pure renderers. The production notifier is the only place that turns match state into edited Telegram messages.

---

## Requirements

- Node.js **22.18+** (Docker image uses Node 22)
- MySQL **8.0.16+** (CHECK constraints are enforced); MySQL **8.4** is used in Docker Compose
- A Telegram bot token from [@BotFather]
- Optional: a private archive channel and an upload group where the bot is an administrator

---

## Local setup

```bash
npm ci
cp .env.example .env
# edit .env — never commit it
npm run db:migrate
npm run dev
```

The bot uses **long polling** by default, so no public HTTPS endpoint is required. The architecture keeps the Telegram API boundary separate, so webhook deployment can be added later without rewriting services.

### Useful scripts

| Command                      | Purpose                                                                    |
| ---------------------------- | -------------------------------------------------------------------------- |
| `npm run dev`                | Watch mode with `tsx`                                                      |
| `npm run build`              | Compile to `dist/`                                                         |
| `npm start`                  | Run compiled output                                                        |
| `npm run db:migrate`         | Apply migrations                                                           |
| `npm run db:rollback`        | Roll back the latest migration                                             |
| `npm run db:status`          | Show migration status                                                      |
| `npm run db:reset`           | Drop all tables (non-production only; `*_test`/`*_dev` or `--force`)       |
| `npm run db:reset:game`      | Wipe game data from a live database (`--yes`; preserves admins/config)     |
| `npm run telegram:configure` | Apply bot name, bio, commands, and archive/upload chat copy                |
| `npm run typecheck`          | Strict TypeScript check                                                    |
| `npm run lint`               | ESLint                                                                     |
| `npm run test`               | Unit + integration tests (integration skipped without `TEST_DATABASE_URL`) |
| `npm run test:unit`          | Unit tests                                                                 |
| `npm run test:integration`   | MySQL integration tests                                                    |

---

## Configuration

All configuration is validated at startup. See `.env.example` for every variable.

| Variable                   | Required       | Notes                                           |
| -------------------------- | -------------- | ----------------------------------------------- |
| `BOT_TOKEN`                | yes (runtime)  | Never logged; pino redacts it                   |
| `BOT_USERNAME`             | recommended    | Used for the “Add to Group” button              |
| `DATABASE_URL` or `DB_*`   | yes            | `DATABASE_URL` wins                             |
| `OWNER_TELEGRAM_ID`        | yes            | Numeric ID; gets the owner role at startup      |
| `ADMIN_TELEGRAM_IDS`       | no             | Comma-separated numeric IDs; get the admin role |
| `UPLOAD_GROUP_ID`          | for uploads    | Negative numeric chat ID                        |
| `DATABASE_CHANNEL_ID`      | for uploads    | Negative numeric channel ID                     |
| `REQUIRED_CHAT_ID`         | for membership | Negative numeric chat ID                        |
| `REQUIRED_CHAT_INVITE_URL` | for membership | `https://t.me/...`                              |
| `SUPPORT_USERNAME`         | no             | Without `@`                                     |
| `HEALTH_PORT`              | no             | `0` disables the health endpoint                |
| `AUTO_MIGRATE`             | no             | Docker entrypoint migrates separately           |
| `DRAFT_TICK_INTERVAL_MS`   | no             | Draft scheduler cadence; default 1000 ms        |
| `DRAFT_UI_THROTTLE_MS`     | no             | Countdown caption refresh; default 3000 ms      |
| `BATTLE_TICK_INTERVAL_MS`  | no             | Battle finalization/recovery cadence; 1000 ms   |
| `BATTLE_INTRO_SECONDS`     | no             | Dramatic intro before finalization; default 3s  |

If mandatory membership is not configured, the requirement is disabled and a warning is logged. If upload locations are missing, uploads are disabled with a clear Persian message.

---

## Telegram commands

### Player (English)

- `/start` — register (idempotent), sync profile data, show the private arena menu
- `/duel` / `/fight` — create one group duel lobby (same system)
- `/profile` — level, XP progress, rating, wins/losses/draws, win rate, streaks
- `/rank` — global competitive leaderboard with inline pagination
- `/history` — recent completed matches with full result screens
- `/help` — arena, battle, XP, and rating guide

Lobby buttons:

- `⚔️ ACCEPT CHALLENGE` — atomically reserve both players and edit the same message
- `⚡ QUICK MATCH` — enter the group-scoped matchmaking queue
- `✖ CANCEL CHALLENGE` — challenger-only cancellation

Quick match pairing is group-scoped, uses a persisted queue, and recovers safely after a restart. Queue messages are edited to “opponent found”; the match itself gets one persisted media panel. At 5/5 the panel exposes `⚔️ BEGIN BATTLE`; either participant can start, and the server validates both lineups and match state.

### Admin (Persian only)

- `/admin` — private panel (never advertised in bot commands)
- Card list, paginated browsing, search, and detail
- Card activation/deactivation for future drafts
- Validated name/power/stamina/agility editing without touching historical snapshots
- Uploader access-level management: add by numeric ID and/or @username, card counts,
  per-uploader card browsing, role removal, and confirmed card purge
- Upload guide and wizard
- Bot statistics
- Administrative action log
- Completed-match history inspection
- Owner-only administrator management with confirmation screens
- Dynamic settings panel for the upload group, archive channel, membership chat/invite,
  and support username, stored in `bot_config`
- Owner-only, typed-confirmation database reset with a preflight summary, active-match
  guard, transaction safety, archive-message cleanup, and an audit entry

The **Uploader** role grants only `cards.upload`; uploaders cannot open `/admin`.
Owners and Admins receive `uploaders.manage`. Used/historical cards are never hard-deleted
during an uploader purge: they are deactivated to preserve match snapshots, while unused
catalog cards are deleted.

### Card draft and auction

After both players enter a match, the bot:

1. Verifies at least **10 active cards**.
2. Creates two **50 ◆** match budgets.
3. Samples ten distinct active cards with `crypto.randomInt` and persisted offsets (no `ORDER BY RAND()`).
4. Snapshots card ID, name, stats, and Telegram `file_id` in `match_deck`.
5. Presents one card at a time in a single media panel.

For each card:

- **One claim** → free award when the 8-second window closes.
- **Two claims** → live auction.
- **No claims** → deterministic fallback to the player with fewer cards; ties alternate priority.
- **One player already at five** → remaining cards are auto-awarded to the eligible player.

Auction rules:

- Minimum first bid `1 ◆`; buttons add `+1`, `+5`, or `+10`.
- Only the trailing participant may counterbid; self-overbids are rejected.
- Bids never deduct before settlement and cannot exceed the remaining balance.
- Inactivity deadline is 8 seconds; hard maximum is 45 seconds.
- A bid resets inactivity but never extends the 45-second cap.
- No legal counterbid → immediate settlement.
- No bids → free award to the first claimer.
- Settlement, card assignment, and budget deduction are one transaction with unique constraints.

The match panel transitions from lobby → media draft → auction → complete, editing the same message. The initial media panel is created before the old text lobby is deleted.

### Deterministic battle

The primary match panel advances from draft → `⚔️ BEGIN BATTLE` → a short cinematic intro → final result. Combat is independent of grammY and Telegram:

| Round | Profile  | Power | Stamina | Agility |
| ----- | -------- | ----: | ------: | ------: |
| 1     | Balanced |    35 |      30 |      35 |
| 2     | Power    |    60 |      25 |      15 |
| 3     | Stamina  |    15 |      60 |      25 |
| 4     | Agility  |    20 |      20 |      60 |
| 5     | Finale   |    40 |      30 |      30 |

`Combat Score = Power×Wp + Stamina×Ws + Agility×Wa` using integer arithmetic. A round win is 3 points, a draw 1 point each. **If two cards have exactly the same combat score, the higher Stamina wins the round (Stamina tie-break). An exact Stamina tie makes the round a draw.**

After five rounds:

1. More round points wins.
2. Equal points → higher aggregate combat score wins.
3. Equal points and aggregate → official draw.

The current ruleset version is **2**. Historical results keep their own version.

There are no random multipliers, critical hits, level bonuses, or dice. Identical snapshots and ruleset version always produce identical rounds, scores, narrative, and winner. Losing cards are struck through in the result and history screens; the primary media message is edited in place.

### Progression and rating

- Victory **100 XP**, defeat **40 XP**, draw **60 XP**.
- Level threshold: `100 + 50 × (level - 1)` to advance from level `L` to `L+1`.
- Level is derived from lifetime XP; multiple thresholds are handled safely.
- Statistics update once per completed match: matches, wins, losses, draws, current streak, best streak.
- Starting rating **1000**, K-factor **32**, floor **100**. The challenger's rounded delta is mirrored to the opponent. At the floor the floor absorbs the remainder; the exact deltas are stored in `player_rating_history`.
- XP, levels, and ratings never modify combat scores.

### Card upload

1. An authorized Owner, Admin, or Uploader sends a photo to the configured upload group.
2. They either reply to it with `/ucard` or use `/ucard` as the caption.
   Ordinary players receive **no reply at all** to this staff-only command.
3. A Persian wizard collects name, power, stamina, and agility (integers `1..100`).
4. The bot normalizes the name and compares `normalized_name` and Telegram `file_unique_id`.
5. Duplicates show the existing card’s details and image, and require the explicit **“ثبت با وجود تکرار”** button.
6. On confirmation, the image is sent to the archive channel, the card is inserted in one transaction with a permanently reserved sequential ID, and the wizard panel becomes the success panel.
7. Cancellation and stale-session recovery are supported. A failed archive upload rolls the session back to a retryable state.

---

## Database

Kysely migrations live in `src/database/migrations/`. The schema includes:

`users`, `player_profiles`, `roles`, `permissions`, `role_permissions`, `user_roles`, `telegram_chats`, `counters`, `cards`, `card_upload_sessions`, `matches`, `matchmaking_queue`, `match_participants`, `player_reservations`, `match_state_events`, `match_budgets`, `match_deck`, `match_claims`, `match_cards`, `auctions`, `auction_bids`, `match_card_transactions`, `battle_results`, `battle_rounds`, `player_rating_history`, `xp_transactions`, `admin_actions`, `bot_config`, `telegram_updates`, `admin_flows`.

Key guarantees:

- Telegram IDs are `BIGINT`; internal IDs are `BIGINT` auto-increment.
- InnoDB, utf8mb4, explicit foreign keys, CHECK constraints, and indexes.
- `player_reservations` is a per-user primary-key lock: a player cannot be in two lobbies, two queues, or a lobby and a queue at once.
- Card IDs come from the transactional `counters` row; IDs are never reused after deletion.
- Telegram update IDs are claimed atomically, preventing duplicate command/callback execution across restarts.
- Match transitions are validated by `src/game/state-machine.ts`; events are audited in `match_state_events`.
- Match states now include `CARD_DRAFT` and `READY_FOR_BATTLE`.
- `match_deck` snapshots are immutable after initialization.
- `match_claims` is unique per match/card/player.
- `match_cards` is unique per match/card and per owner/team slot (max five).
- `match_card_transactions` is unique per match/card and records the post-settlement balance.
- `auctions` is unique per match/card position; `auction_bids` records every accepted counterbid.
- Deck, budget, claim, auction, and assignment rows are all transactional and survive restarts.
- `battle_results` is unique per match and stores outcome, round/aggregate scores, XP, before/after ratings, ruleset version, and UI-render state.
- `battle_rounds` stores immutable per-round card names, stats, media references, scores, points, and narrative.
- `player_rating_history` is unique per match/player and records previous rating, delta, new rating, ruleset version, and timestamp.
- `xp_transactions` is unique per match/player for match rewards.
- `player_profiles` now carries draws and competitive rating alongside the existing XP/level/statistics fields.

---

## Tests

The suite uses Vitest and a real MySQL database for integration tests. Telegram is replaced with a fake API and fake match notifier — no real Telegram credentials are needed or used.

```bash
# unit only
npm run test:unit

# all tests against a disposable database
TEST_DATABASE_URL='mysql://root:password@127.0.0.1:3306/infinity_war_test' npm test
```

Coverage highlights:

- registration and repeated `/start` never reset progression
- owner/admin permissions, unauthorized access, owner-only admin management
- membership enabled/disabled, caching, fresh verification
- card stat validation, name normalization, duplicate detection by name and file
- confirmed duplicate uploads, cancellation, archive failure recovery, idempotent confirmation
- permanent sequential card IDs and concurrent allocation
- Telegram update deduplication, including concurrent claims
- lobby creation, self-challenge prevention, busy-player prevention, simultaneous acceptance, multiple-match prevention, cancellation, expiry, delivery failure cleanup
- matchmaking duplicate prevention, group boundaries, pairing, restart recovery, failed-message recovery
- deck uniqueness, snapshots, inactive-card exclusion, insufficient-pool rejection
- single/both/no claims, deterministic fallback alternation, auto-award at five
- exact 5/5 completion to `READY_FOR_BATTLE`
- auction +1/+5/+10, self-overbid, stale auction, insufficient balance, no-counter settlement,
  no-bid free award, maximum duration, idempotent/concurrent settlement, restart settlement
- panel transitions, media edits, missing-message recovery, no extra persistent messages
- all five battle profiles, exact integer scores, Stamina tie-break, aggregate tie-break, official draws
- 1,000 identical battle runs producing identical structures
- victory/defeat/draw XP, level thresholds, multi-level cumulative XP, zero-match profiles, win rate, streaks
- Elo equal/unequal ratings, draws, rating floor, deterministic updates
- atomic finalization, duplicate/concurrent finalization, concurrent matches for one player
- restart recovery, result-render failure recovery, missing result-panel recovery
- permanent history, participant authorization, catalog-edit snapshot immutability, reservation release
- admin card activation/deactivation, validated card edits, match-history permissions
- uploader role add/remove, numeric-ID + username resolution, card counts, safe purge,
  historical-card retention, and silent `/ucard` rejection for ordinary players
- admin, match-history, rank, and history page-zero callbacks
- database reset: admin preservation, player/card/match deletion, counter reset,
  archive-message cleanup, active-match guard, and owner-only enforcement
- dynamic settings validation and persistence
- migrations up (001 → 005) → rollback 005 → up again

The current automated suite contains **175 tests across 19 files**. The migration test creates
and drops its own temporary database and never touches production data.

> Real Telegram API integration was **not** executed because no live bot credentials were provided. All Telegram interactions in tests are mocked at the `TelegramApi` boundary.

---

## Production service

The application has also been deployed on the `app-01` server as a systemd service:

- The existing `super-nova.service` runs `/usr/bin/node dist/index.js` (service name kept for zero-downtime deployment)
- environment is loaded from a mode-`600` `.env`
- MySQL 8 is local-only on `127.0.0.1`
- health endpoint: `http://127.0.0.1:3000/healthz`
- `Restart=always` with a 5-second delay
- logs go to `journalctl -u super-nova`

For MySQL 8 `caching_sha2_password`, RSA public-key retrieval is enabled only when
the database host is strict loopback. Remote database URLs must use TLS or an explicit key.

## Docker

```bash
cp .env.example .env
# set BOT_TOKEN, DB_PASSWORD, MYSQL_ROOT_PASSWORD, OWNER_TELEGRAM_ID, etc.
docker compose up -d --build
docker compose logs -f bot
```

The image:

- runs as a non-root user
- applies migrations before starting via `docker-entrypoint.sh`
- exposes a `GET /healthz` health endpoint
- uses `restart: unless-stopped`
- persists MySQL data in the `infinity-war-db` volume
- handles `SIGTERM` for graceful shutdown

The health port is bound to `127.0.0.1` on the host by default.

---

## Security and operations

- Strict Zod environment validation; no secrets in code or logs.
- Pino structured logs with redaction for tokens, passwords, and authorization headers.
- Parameterized SQL through Kysely; no string-built user input.
- Server-side authorization for every admin action and match mutation.
- Callback data contains resource IDs only, never actor identity or permission claims.
- In-memory rate limiting for commands (6/10s) and callbacks (12/10s) per user.
- Graceful shutdown with a 15s force timeout.
- Health check verifies the MySQL connection.
- Maintenance loop expires lobbies, recovers missing match messages, cleans stale upload sessions, prunes deduplication rows, and sweeps rate-limit buckets.

---

## Phase boundaries

**Implemented in Phase 1**

- Foundation, schema, migrations, migrations rollback
- Account registration and progression schema
- Membership gate
- Persian admin panel with RBAC
- Card upload wizard, duplicate detection, archive channel, permanent IDs
- Duel lobbies, quick matchmaking, state machine, concurrency safety
- Tests, build, Docker deployment scaffolding

**Implemented in Phase 2**

- Active-card verification and cryptographically sampled ten-card decks
- Immutable deck snapshots and match-scoped budgets
- Eight-second claim windows with deterministic fallback
- Live persisted auctions with +1/+5/+10 bids and hard 45-second cap
- Atomic settlement, budget deduction, and card assignment
- Single media match panel with draft, auction, and completion states
- Scheduler recovery, panel recovery after restart, and duplicate settlement protection
- `READY_FOR_BATTLE` completion with 5/5 team previews

**Implemented in Phase 3**

- Deterministic five-round battle engine with a versioned ruleset
- Cinematic intro, round-by-round result screen, defeated-card strikethrough
- Atomic finalization: result + rounds + XP + stats + rating + completion + reservation release
- Permanent XP, levels, records, win rates, streaks, and competitive rating
- Paginated global leaderboard and private match history with full result screens
- Admin card activation/deactivation and validated name/stat editing
- Persian admin match-history inspection
- Restart, duplicate-finalization, concurrent-progression, and Telegram-failure recovery

**Deliberately not implemented**

- Webhook mode (polling is used; the API boundary is ready)
- A composed image with ten thumbnails; the result is an edited media caption with defeated cards struck through
- Real Telegram acceptance testing in an automated harness (manual API checks only where credentials exist)

---

## Operational notes

- The bot must be an **administrator** in the upload group and archive channel.
- For private archive channels, the `DATABASE_CHANNEL_ID` must be the raw negative chat ID.
- Do not use `db:reset` against production.
- Telegram inline keyboards are shared by everyone viewing one message. Bid increments are
  computed for the trailing bidder; the leading bidder sees the same buttons but the server
  rejects a self-overbid. Per-user keyboards are not possible on a single Telegram message.
- A result image composed from ten thumbnails would require an additional image pipeline and
  Telegram file downloads. The current result uses the existing card media and strikes through
  defeated cards in the caption, which is resilient and needs no extra dependency.
- Temporary claims and auction bids are retained for audit after completion. The match state is
  `COMPLETED`, so cards, budgets, claims, and bids cannot be reused by any game action.
- Rotate the bot token immediately if it is ever pasted into a log or chat.
- Back up the MySQL volume before upgrades.
