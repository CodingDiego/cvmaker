# CVMaker

Free, open-source CV/resume builder. Pick a template, fill in your details with a
live preview, and export to PDF or DOCX. Multi-language (English / Español / Português),
ATS-friendly designs, CVs saved to your account.

Production: **[free-cv.com](https://free-cv.com)**

---

## Features

- **Live editor** — autosaving form with a real-time preview of the rendered resume.
- **ATS-friendly designs** — six free designs. Every one is a single column of real text
  in reading order with standard section headings, so applicant-tracking systems can
  parse it.
- **PDF & DOCX export** — rendered on request, never stored. The preview, the PDF and the
  Word file come from one layout engine and the same font files, so lines and pages break
  in the same place in all three.
- **Accounts & security** — email/password auth (Argon2), email verification, password
  reset, optional TOTP two-factor, active-session management with refresh-token rotation.
- **Fair-use limits** — see [Limits](#limits).
- **i18n** — subdomain routing (`en.`/`es.`/`pt.`), mapped to an internal `[lang]`
  segment by `next.config.ts`, with a custom dictionary system.
- **Billing** — optional Pro plan via [Polar](https://polar.sh) (premium templates live in
  a private overlay; the open-source build ships free templates only).
- **Bot protection** — Vercel BotID gating on sensitive auth/account actions.

## Tech stack

| Area            | Choice                                                              |
| --------------- | ------------------------------------------------------------------- |
| Framework       | Next.js 16 (App Router, React 19, React Compiler, Cache Components) |
| Language        | TypeScript                                                          |
| UI              | Base UI + shadcn-style components, Tailwind CSS v4                  |
| Data layer      | Drizzle ORM + Neon (serverless Postgres)                            |
| Quotas / rate limits | One Postgres table (`counters`)                                |
| Email           | Resend + React Email                                                |
| Payments        | Polar                                                               |
| Auth crypto     | `@node-rs/argon2`, `jose` (JWT), `otplib` (TOTP)                    |
| Client state    | TanStack Query, Zustand, nuqs                                       |
| Package manager / test runner | Bun                                                   |

> ⚠️ **This is not the Next.js you may know.** This repo runs a build of Next.js with
> breaking changes vs. older releases. Read the guides in `node_modules/next/dist/docs/`
> before writing framework-level code, and heed deprecation notices. See
> [`AGENTS.md`](AGENTS.md).

## Project structure

```
src/
  app/[lang]/            Localized routes (locale comes from the subdomain, not the URL)
    (marketing)/         Landing, templates, legal, checkout return
    (auth)/              Login, register, reset, verify
    (app)/               Dashboard + editor (authenticated)
  app/api/               Route handlers (cvs, auth, exports, webhooks, cron…)
  components/            UI primitives + feature components
  lib/
    auth/                Sessions, JWT, password, TOTP, cookies, server actions
    cv/                  CV CRUD, store, autosave, exports
    billing/             Entitlements + Polar checkout
    query/               TanStack Query setup
  templates/             Design catalog + layout engine
    designs/             The free designs, as data
    fonts/               Font files used by the preview, the PDF and the Word file
    preview/             On-screen pages
    render/              Server-only PDF and DOCX writers
  i18n/                  Locale config + en/es/pt dictionaries
  db/                    Drizzle schema + client
  proxy.ts               Session refresh (locale routing lives in next.config.ts)
drizzle/                 SQL migrations + snapshots
scripts/                 Smoke / preload scripts
```

## Getting started

### Prerequisites

- [Bun](https://bun.sh) (package manager + test runner; npm/pnpm also work for installing)
- A Postgres database — a [Neon](https://neon.tech) free project, or `compose.yaml` for a
  local one.

Resend and Polar are optional in development: without them, verification and reset links
are logged to the console instead of emailed, and payment routes stay inert. Only
`DATABASE_URL` and the three `AUTH_*` secrets are strictly required to boot.

### 1. Install

```bash
bun install
```

### 2. Configure environment

```bash
cp .env.example .env.local
```

Fill in at least:

```bash
DATABASE_URL=...                  # Neon connection string
AUTH_JWT_SECRET=...               # openssl rand -base64 32
AUTH_REFRESH_PEPPER=...           # openssl rand -base64 32
AUTH_TOTP_ENCRYPTION_KEY=...      # openssl rand -base64 32
```

See [`.env.example`](.env.example) for the full list (Resend, Polar, cron).

### 3. Set up the database

For a local database instead of Neon, start it and copy the two values from the top of
[`compose.yaml`](compose.yaml) into `.env.local`:

```bash
docker compose up -d --wait
```

```bash
bun run db:migrate     # apply migrations
# or, for quick local iteration:
bun run db:push        # push schema without a migration
bun run db:studio      # open Drizzle Studio
```

### 4. Run the dev server

```bash
bun run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Scripts

| Script                | What it does                                  |
| --------------------- | --------------------------------------------- |
| `bun run dev`         | Start the dev server                          |
| `bun run build`       | Production build                              |
| `bun run start`       | Serve the production build                    |
| `bun run lint`        | ESLint                                        |
| `bun test`            | Run unit tests (`*.test.ts`)                  |
| `bun run db:generate` | Generate a migration from schema changes      |
| `bun run db:migrate`  | Apply migrations                              |
| `bun run db:push`     | Push schema directly (dev only)               |
| `bun run db:studio`   | Open Drizzle Studio                           |
| `bun run debug-pr`    | `next build --debug-prerender`                |

## Limits

Set in [`src/lib/billing/entitlements.ts`](src/lib/billing/entitlements.ts).

|                      | Free            | Pro             |
| -------------------- | --------------- | --------------- |
| Saved CVs            | 5               | 100             |
| Downloads per day    | 30              | 200             |
| New CVs per day      | 20              | 100             |
| Autosaves per day    | 3,000           | 6,000           |

An account with an unverified email gets 1 CV and 3 downloads a day. Both plans allow 10
downloads and 60 saves a minute. A ZIP counts as one download, a download that fails on our
side is given back (up to 3 a day), and days end at 00:00 UTC.

If Pro lapses, every CV stays readable, editable and deletable. New ones need a free slot,
and a CV on a Pro template has to move to a free one before it can be downloaded.

## Adding a design

A design is one entry in `FREE_DESIGNS` in
[`designs/index.ts`](src/templates/designs/index.ts): its fonts, header and heading style,
sizes and spacing. The preview, PDF and DOCX writers all read that entry, so there is no
per-format code to write.

Then run `bun test`, which renders every design to PDF and DOCX and checks that the text
comes out complete and in order.

> Premium (`access: "pro"`) designs are **not** in this repo. They live in a private
> `/.premium` overlay (`designs.ts`) behind the `@premium` alias, which is an empty list in
> the open-source build.

## Deployment

Built for [Vercel](https://vercel.com): Next.js, BotID and a daily cron job
(`/api/cron/reconcile-billing`). Bring your own Neon, Resend and Polar accounts and set the
matching environment variables. Project config lives in [`vercel.ts`](vercel.ts).

Migrations don't run on deploy. Apply them with `bun run db:migrate` against the target
database before you ship code that needs them.

## Contributing

Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md).

## License

CVMaker is licensed under the [GNU Affero General Public License v3.0](LICENSE).
