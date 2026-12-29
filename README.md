# Forum API

NestJS backend for forum-app.

## Project structure

```
src/
├── app/              # App module (imports feature modules)
├── config/           # Env config service (EnvService)
├── database/         # TypeORM data source, migrations, seed
│   └── migrations/
├── filters/          # Global exception filters
├── modules/          # Feature modules (modular structure)
│   ├── auth/         # Supabase Auth, guards, token verification
│   ├── health/
│   ├── root/
│   ├── tags/         # Tag entity + user_tag junction (stable goal keys)
│   └── users/        # User entity + onboarding / profile
│       ├── dto/
│       └── onboarding/
└── main.ts
```

**Flow:**

- **Modular structure** – Each feature lives in its own module (controller, service, tests).
- **DI with tokens** – Services use injection tokens (`ROOT_SERVICE`, `HEALTH_SERVICE`) via `@Inject()` for loose coupling and easier testing.
- **Auth** – Supabase verifies access tokens (`SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`). `@Public()` marks routes as unauthenticated. Protected routes require `Authorization: Bearer <token>`.
- **Database** – TypeORM + Postgres (Supabase). Entities: `User`, `Tag`, and a `user_tag` junction. Schema changes are versioned as migrations under `src/database/migrations` (`synchronize` is off). The `users` table's primary key `supabaseUid` is a FK onto Supabase's `auth.users(id)`.
- **Onboarding** – The client collects role, goals, and profile info across three UI steps, then submits everything in one request. Completion is tracked by `users.onboarded_at` (non-null = onboarded). Goal tags use stable `tags.key` values (e.g. `raise_capital`), not display names.

## Setup

```bash
bun install
```

### Environment files

The app loads env vars based on `NODE_ENV`:

| File              | Used when                            |
| ----------------- | ------------------------------------ |
| `.env`            | `NODE_ENV` is unset or `development` |
| `.env.production` | `NODE_ENV=production`                |

Create your local dev file:

```bash
cp .env.example .env
```

Required variables:

| Variable                    | Description                                             |
| --------------------------- | ------------------------------------------------------- |
| `PORT`                      | Port the API listens on (default `3001`)                |
| `NODE_ENV`                  | `development` or `production`                           |
| `CORS_ORIGIN`               | Comma-separated allowed origins                         |
| `SUPABASE_URL`              | Supabase project API URL                                |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role key (server-only, never expose to clients) |
| `DB_HOST`                   | Postgres host                                           |
| `DB_PORT`                   | Postgres port                                           |
| `DB_NAME`                   | Database name                                           |
| `DB_USERNAME`               | Postgres username                                       |
| `DB_PASSWORD`               | Postgres password                                       |
| `PGSSLMODE`                 | Optional. `no-verify` = TLS without CA check. `verify-full` = verified TLS (needs `DB_SSL_CA` or `PGSSLROOTCERT`). |
| `DB_SSL_CA`                 | Optional. PEM of the Supabase DB CA (Heroku). Required for verified TLS. |
| `PGSSLROOTCERT`             | Optional. Path to that CA file instead of `DB_SSL_CA`. |
| `SENDBIRD_APP_ID`           | Optional. Sendbird application ID                        |
| `SENDBIRD_API_TOKEN`        | Optional. Master API token (server-only; not a user access token) |

**Sendbird auth:** set **Access token permission = Deny login** in the Sendbird dashboard. Users are created with `issue_access_token: false`. The app never logs in with a permanent Sendbird access token — `GET /chat/session` upserts the user and returns a short-lived **session token** from `POST /v3/users/{user_id}/token`, which the client passes to `SendbirdChat.connect(userId, token)`.

### Supabase local dev

Prefer [forum-server](../forum-server) for the full stack (`forum dev`). For API-only work:

```bash
# 1. Login to Supabase
npx supabase login

# 2. Link to the remote project
#    Find <project-ref> in your Supabase dashboard URL: supabase.com/dashboard/project/<project-ref>
npx supabase link
# 3. Configure local settings in supabase/config.toml (ports, auth, storage, etc.)

# 4. Start the local stack
npx supabase start
```

After start, local services run at:

| Service | URL                                                       |
| ------- | --------------------------------------------------------- |
| API     | `http://127.0.0.1:54321`                                  |
| Studio  | `http://127.0.0.1:54323`                                  |
| Email   | `http://127.0.0.1:54324` (Inbucket; `http://mail.forum.test` via forum-server) |
| DB      | `postgresql://postgres:postgres@127.0.0.1:54322/postgres` |

Local `supabase/config.toml` has **email confirmations enabled** so signup sends a verification email to Inbucket. Restart Supabase after changing auth settings: `forum down && forum dev` or `supabase stop && supabase start`.

**Local email rate limit:** `auth.rate_limit.email_sent` is set to **100/hour** for development (Supabase default is 2). If you still see `Email rate limit exceeded`, restart the stack so the new limit applies. Failed signup attempts also count toward the limit — use unique emails or wait for the hourly bucket to reset. Verification emails appear in Inbucket at http://mail.forum.test.

```bash
npx supabase stop   # when done
```

## Database & migrations

TypeORM is configured in `src/database/dataSource.config.ts` (also used by the running app via `EnvService.getDBConfig`). `synchronize` is off — all schema changes go through migrations in `src/database/migrations`, which are registered explicitly in the data source's `migrations` array.

Heroku only runs the web process (`Procfile`). TypeORM migrate + seed and `supabase/migrations/` are applied by [`.github/workflows/database.yml`](.github/workflows/database.yml) on merge to `main` (path-filtered) or via **Actions → Deploy database → Run workflow**. PRs that touch the same paths run a **check only**: TypeORM `migration:show` (verifies Session pooler auth) and `supabase db push --dry-run` — nothing is applied until merge. Required secrets: `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_ID`, `SUPABASE_DB_PASSWORD` (or `DB_PASSWORD`) — see `AGENTS.md`. Pooler host is resolved automatically via `supabase link` (no `DB_HOST` secret). Keep Heroku’s runtime `DB_*` in sync with the same database password so the app can connect after deploy. Remote Supabase needs TLS. Encrypt-only (`PGSSLMODE=no-verify`) boots on Heroku because the dyno does not trust Supabase's private CA. For **verified** TLS (`verify-full`): download the CA from the project dashboard (**Database → Settings → SSL Configuration**), set `DB_SSL_CA` to that PEM (or `PGSSLROOTCERT` to a file path), then set `PGSSLMODE=verify-full`. `rejectUnauthorized: true` without `ca` uses the public CA store and crashes the web dyno (H10/503).

```bash
# Apply all pending migrations (runs the full chain on a fresh DB)
bun run migration:run

# Revert the last applied migration
bun run migration:revert

# Generate a migration from entity changes (NAME=MyChange)
NAME=MyChange bun run migration:generate

# Create an empty migration (MIGRATION_NAME=MyChange)
MIGRATION_NAME=MyChange bun run migration:create

# Seed goal tags (idempotent; also run via `forum db:seed`)
bun run seed
```

> On a fresh Supabase DB, `migration:run` creates the `migrations` bookkeeping table, then applies every migration in timestamp order. Never edit or delete a migration that has already run on a shared DB — add a new one instead.

### Onboarding migration (`1783100000000-RefactorOnboarding`)

This migration:

- Adds `tags.key` (unique) and reseeds eight goal tags with stable keys
- Replaces `users.onboard_process` enum with `users.onboarded_at` timestamptz
- Truncates existing tag / user_tag data (goal names no longer map 1:1)

After migrating, run `forum db:seed` (or `bun run seed`) on fresh environments.

## Routes

See [AGENTS.md](./AGENTS.md) and [../ARCHITECTURE.md](../ARCHITECTURE.md) for the full guard model.

| Method | Path              | Auth | Guards | Description                                      |
| ------ | ----------------- | ---- | ------ | ------------------------------------------------ |
| GET    | /                 | No   | `@Public()` | Hello World                                 |
| GET    | /health           | No   | `@Public()` | Health check                                |
| GET    | /auth/me          | Yes  | JWT (email verification skipped) | Current user + profile |
| POST   | /user/onboarding  | Yes  | JWT + verified + not onboarded | Complete onboarding (atomic submit) |
| PATCH  | /user/onboarding/draft | Yes | JWT + verified + not onboarded | Save in-progress draft |
| PATCH  | /user/profile     | Yes  | JWT + verified + onboarded | Update profile (partial; includes `avatarUrl`) |
| GET    | /me/accounts      | Yes  | JWT + verified + onboarded | Personal + startup/investor account summaries |
| POST   | /profiles/startup | Yes  | JWT + verified + onboarded | Create startup profile |
| PATCH  | /profiles/startup | Yes  | JWT + verified + onboarded | Update own startup profile |
| GET    | /profiles/startup/:id | No | `@Public()` | Public startup profile |
| POST   | /profiles/investor | Yes | JWT + verified + onboarded | Create investor profile |
| PATCH  | /profiles/investor | Yes | JWT + verified + onboarded | Update own investor profile |
| GET    | /profiles/investor/:id | No | `@Public()` | Public investor profile |
| GET    | /profiles/user/:id | No | `@Public()` | Public user profile |
| GET    | /find             | Yes  | JWT + verified + onboarded | Directory search (`q`, `type`, filters) |
| POST   | /follows          | Yes  | JWT + verified + onboarded | Follow a user/startup/investor |
| DELETE | /follows          | Yes  | JWT + verified + onboarded | Unfollow |
| GET    | /follows/me          | Yes  | JWT + verified + onboarded | List accounts the current user follows |
| GET    | /follows/connections | Yes  | JWT + verified + onboarded | Person-to-person network for chat (`mutual` / `following` / `follower`) |
| GET    | /follows/status   | Yes  | JWT + verified + onboarded | Follow status for a target |
| GET    | /posts            | Yes  | JWT + verified + onboarded | Chronological feed (`limit`, `cursor`); newest first |
| POST   | /posts            | Yes  | JWT + verified + onboarded | Create a post |
| PATCH  | /posts/:id        | Yes  | JWT + verified + onboarded | Update own post (partial) |
| DELETE | /posts/:id        | Yes  | JWT + verified + onboarded | Soft-delete own post |
| PUT    | /posts/:id/reaction | Yes | JWT + verified + onboarded | Set an account's reaction (`{ type, reactorType, reactorId }`) |
| DELETE | /posts/:id/reaction | Yes | JWT + verified + onboarded | Remove an account's reaction (`?reactorType=&reactorId=`) |
| GET    | /chat/session     | Yes  | JWT + verified + onboarded | Upsert Sendbird user + session token |
| POST   | /chat/channels    | Yes  | JWT + verified + onboarded | Open or reuse a 1:1 DM (`{ userId }`) |
| GET    | /chat/unread      | Yes  | JWT + verified + onboarded | Unread message count (0 if chat unset) |

Removed (replaced by the routes above):

- `POST /user/role`
- `POST /user/goals`
- `POST /user/info`

### `GET /auth/me` profile shape

```jsonc
{
  "id": "uuid",
  "email": "user@example.com",
  "profile": {
    "onboarded": true,
    "role": "Founder",
    "name": "Ada Lovelace",
    "occupation": "Founder",
    "age": 30,
    "location": "London",
    "goals": ["raise_capital", "find_cofounders"]
  }
}
```

### `POST /user/onboarding` request body

All fields are required. Goals must be stable tag keys from the seed/migration. Sets `onboarded_at` and clears `onboarding_step`.

```jsonc
{
  "role": "Founder",           // or "Investor"
  "goals": ["raise_capital"],  // at least 1; see seed for valid keys
  "firstName": "Ada",
  "lastName": "Lovelace",
  "age": 30,
  "location": "London",
  "occupation": "Founder"
}
```

### `PATCH /user/onboarding/draft` request body

All fields optional. Saves partial progress for users who have not completed onboarding. Does **not** set `onboarded_at`. Rejected if onboarding is already complete.

```jsonc
{
  "step": 2,
  "role": "Founder",
  "goals": ["raise_capital"],
  "firstName": "Ada",
  "lastName": "Lovelace",
  "age": 30,
  "location": "London",
  "occupation": "Founder"
}
```

`GET /auth/me` returns `profile.onboardingStep` (1–3) while `profile.onboarded` is false.

### Goal tag keys

| Key               | Display name        |
| ----------------- | ------------------- |
| `raise_capital`   | Raise capital       |
| `find_cofounders` | Find co-founders    |
| `gather_feedback` | Gather feedback     |
| `build_following` | Build a following   |
| `discover_startups` | Discover startups |
| `build_deal_flow` | Build deal flow     |
| `network_peers`   | Network with peers  |
| `market_insights` | Market insights     |

### `PATCH /user/profile` request body

Every field is optional; only provided fields are updated. Requires an existing onboarded user.

```jsonc
{
  "role": "Investor",
  "goals": ["discover_startups"],
  "firstName": "Ada",
  "lastName": "Lovelace",
  "age": 31,
  "location": "Paris",
  "occupation": "Angel"
}
```

### `POST` / `PATCH /posts` request body

`CreatePostDto` requires `content` + `visibility`; `UpdatePostDto` makes every field
optional. `profile_id` is always taken from the token, never the body. `imageUrl: null`
clears the image.

```jsonc
{
  "content": "Shipping the new feed today.",
  "visibility": "public",        // "public" | "private"
  "imageUrl": "https://cdn.example.com/a.jpg" // optional, nullable
}
```

### `GET /posts` response shape

Newest-first, keyset-paginated. Pass `?limit=` (1–20, default 10) and `?cursor=` (the
opaque `nextCursor` from the previous page). A post whose author can't be resolved is
omitted. `POST` / `PATCH` return `{ "success": true, "post": <PostResponse> }`.

`viewerReaction` is the personal account's reaction by default. Pass `?reactorType=`
(`user` | `startup` | `investor`) and `?reactorId=` together to read it for an org you own.
`PUT` / `DELETE /posts/:id/reaction` return `{ "success": true, "reactionInfo": … }`.

```jsonc
{
  "items": [
    {
      "id": "uuid",
      "content": "…",
      "visibility": "public",
      "imageUrl": null,
      "createdAt": "2026-09-01T10:30:00.000Z",
      "updatedAt": "2026-09-01T10:30:00.000Z",
      "author": { "id": "uuid", "name": "Ada Lovelace", "href": "/u/ada-lovelace", "accountType": "user" },
      "reactionInfo": {
        "total": 4,
        "counts": { "back": 3, "watch": 0, "signal": 0, "celebrate": 0, "insight": 1 },
        "viewerReaction": "back"
      }
    }
  ],
  "nextCursor": "eyJjIjoi…",  // null on the last page
  "hasMore": true
}
```

## Run

```bash
bun run dev          # development (watch)
bun run start:prod   # production
```

Or via forum-server: `forum dev` / `forum up` (proxied at `http://api.forum.test`).

## Tests

```bash
bun run test         # unit (Jest via Node — required in Docker)
bun run test:e2e     # e2e
```

Key unit tests:

- `email-verified.guard.spec.ts` — email verification guard
- `onboarding-state.guard.spec.ts` — onboarding state guard
- `users/mappers/auth-profile.mapper.spec.ts` — `/auth/me` profile mapping
- `users-onboarding.service.spec.ts` — atomic onboarding + profile updates
- `supabase-auth.guard.spec.ts` — bearer token guard
- `sendbird.client.spec.ts` / `chat.service.spec.ts` — Sendbird session + channels

## Lint

```bash
bun run lint       # check
bun run lint:fix   # check and auto-fix
```
