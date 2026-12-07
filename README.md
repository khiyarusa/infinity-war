# Super Nova 💫

A production-grade anime card battle Telegram bot. Built with **TypeScript**, **Node.js 22**, **grammY**, **MySQL 8**, and **Kysely**, with a deterministic battle model planned for Phase 3.

> **Phase 1** delivers the foundation: database and migrations, player accounts, mandatory membership, Persian admin panel, card upload and archive workflow, duel lobbies, quick matchmaking, automated tests, and deployment scaffolding.

---

## Why this design

- **One match, one message.** Duel lobbies are created once and edited in place for acceptance, cancellation, and expiry. Quick-match status messages are also edited, never spammed.
- **No in-memory game state.** Matches, reservations, queues, upload wizards, admin flows, and update deduplication all live in MySQL.
- **Concurrency first.** Player reservations use a primary-key lock row; match acceptance locks the match row; card IDs come from a transactional counter. Simultaneous accepts produce exactly one winner.
- **Telegram data is never trusted for authorization.** Callback data carries only resource IDs. The acting Telegram user is resolved from the update and re-checked against roles, reservations, and match participation on the server.
- **Cards are catalog-only.** Phase 1 stores the card catalogue and archive references. Match-scoped budgets, ownership, and auctions are schema-ready but intentionally not implemented.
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
  keyboards/         inline keyboards (English player / Persian admin)
  services/          account, permissions, membership, cards, uploads,
                     matches, matchmaking, stats, update dedupe, admin flows
  shared/            errors, logger, validation, HTML escaping, time
  telegram/          small Telegram API boundary (mockable)
  views/             message renderers + production notifier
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

| Command                    | Purpose                                                                    |
| -------------------------- | -------------------------------------------------------------------------- |
| `npm run dev`              | Watch mode with `tsx`                                                      |
| `npm run build`            | Compile to `dist/`                                                         |
| `npm start`                | Run compiled output                                                        |
| `npm run db:migrate`       | Apply migrations                                                           |
| `npm run db:rollback`      | Roll back the latest migration                                             |
| `npm run db:status`        | Show migration status                                                      |
| `npm run db:reset`         | Drop all tables (non-production only; `*_test`/`*_dev` or `--force`)       |
| `npm run typecheck`        | Strict TypeScript check                                                    |
| `npm run lint`             | ESLint                                                                     |
| `npm run test`             | Unit + integration tests (integration skipped without `TEST_DATABASE_URL`) |
| `npm run test:unit`        | Unit tests                                                                 |
| `npm run test:integration` | MySQL integration tests                                                    |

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

If mandatory membership is not configured, the requirement is disabled and a warning is logged. If upload locations are missing, uploads are disabled with a clear Persian message.

---

## Telegram commands

### Player (English)

- `/start` — register (idempotent), sync profile data, show the private arena menu
- `/duel` / `/fight` — create one group duel lobby (same system)
- `/profile` — level, XP, matches, wins/losses, streaks
- `/help` — arena guide

Lobby buttons:

- `⚔️ ACCEPT CHALLENGE` — atomically reserve both players and edit the same message
- `⚡ QUICK MATCH` — enter the group-scoped matchmaking queue
- `✖ CANCEL CHALLENGE` — challenger-only cancellation

Quick match pairing is group-scoped, uses a persisted queue, and recovers safely after a restart. Queue messages are edited to “opponent found”; the match itself gets one new message.

### Admin (Persian only)

- `/admin` — private panel (never advertised in bot commands)
- Card list, card search, card detail
- Upload guide and wizard
- Bot statistics
- Administrative action log
- Owner-only administrator management with confirmation screens

### Card upload

1. An authorized admin sends a photo to the configured upload group.
2. They either reply to it with `/upload_card` or use `/upload_card` as the caption.
3. A Persian wizard collects name, power, speed, and agility (integers `1..100`).
4. The bot normalizes the name and compares `normalized_name` and Telegram `file_unique_id`.
5. Duplicates show the existing card’s details and image, and require the explicit **“ثبت با وجود تکرار”** button.
6. On confirmation, the image is sent to the archive channel, the card is inserted in one transaction with a permanently reserved sequential ID, and the wizard panel becomes the success panel.
7. Cancellation and stale-session recovery are supported. A failed archive upload rolls the session back to a retryable state.

---

## Database

Kysely migrations live in `src/database/migrations/`. The Phase 1 schema includes:

`users`, `player_profiles`, `roles`, `permissions`, `role_permissions`, `user_roles`, `telegram_chats`, `counters`, `cards`, `card_upload_sessions`, `matches`, `matchmaking_queue`, `match_participants`, `player_reservations`, `match_state_events`, `match_budgets`, `match_cards`, `auctions`, `auction_bids`, `xp_transactions`, `admin_actions`, `bot_config`, `telegram_updates`, `admin_flows`.

Key guarantees:

- Telegram IDs are `BIGINT`; internal IDs are `BIGINT` auto-increment.
- InnoDB, utf8mb4, explicit foreign keys, CHECK constraints, and indexes.
- `player_reservations` is a per-user primary-key lock: a player cannot be in two lobbies, two queues, or a lobby and a queue at once.
- Card IDs come from the transactional `counters` row; IDs are never reused after deletion.
- Telegram update IDs are claimed atomically, preventing duplicate command/callback execution across restarts.
- Match transitions are validated by `src/game/state-machine.ts`; events are audited in `match_state_events`.

Phase 2 tables (`match_budgets`, `match_cards`, `auctions`, `auction_bids`) are created but **no Phase 2 mechanics are implemented**.

---

## Tests

The suite uses Vitest and a real MySQL database for integration tests. Telegram is replaced with a fake API and fake match notifier — no real Telegram credentials are needed or used.

```bash
# unit only
npm run test:unit

# all tests against a disposable database
TEST_DATABASE_URL='mysql://root:password@127.0.0.1:3306/super_nova_test' npm test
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
- migrations up → status → rollback → up again

The migration test creates and drops its own temporary database and never touches production data.

> Real Telegram API integration was **not** executed because no live bot credentials were provided. All Telegram interactions in tests are mocked at the `TelegramApi` boundary.

---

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
- persists MySQL data in the `super-nova-db` volume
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

**Deliberately not implemented**

- Match budgets and card drafting (Phase 2)
- Claim/auction mechanics (Phase 2)
- Battle engine and XP awards (Phase 3)
- Webhook mode (polling is used; the API boundary is ready)
- Real Telegram acceptance testing (no credentials)

---

## Operational notes

- The bot must be an **administrator** in the upload group and archive channel.
- For private archive channels, the `DATABASE_CHANNEL_ID` must be the raw negative chat ID.
- Do not use `db:reset` against production.
- Rotate the bot token immediately if it is ever pasted into a log or chat.
- Back up the MySQL volume before upgrades.
