# We Talk — Friends-Only Messaging

A private messaging app built around a simple rule: **you can only message
people you have added as friends.** No public rooms, no strangers — just
1:1 conversations and small groups with people you know. Available on the
web and as an Android app.

**Live:** [we-talk.kaunghtetzanthar.com](https://we-talk.kaunghtetzanthar.com)

## Features

- **Friends-only by design** — send and accept friend requests before any
  conversation can start
- **1:1 direct messages and group chats**
- **Rich messages** — text, photos, voice messages, reactions, replies,
  and message editing
- **Read ticks, typing indicators, and online / last-seen presence**
- **Push notifications** (Firebase Cloud Messaging) so messages arrive
  even when the app is closed
- **Wallpapers and profile photos** for personalisation
- **Verified sign-up** — email accounts are confirmed with a 6-digit
  one-time code sent by Gmail; Google sign-in is supported when configured
- **Android app** via Capacitor, with stable signing so updates install
  cleanly over previous versions

## How It Works

The app uses short-interval polling against the database rather than a
persistent socket server: clients fetch new messages every ~1.5 seconds,
send typing pings every 5 seconds, and heartbeat presence every 10 seconds.
This keeps the whole system on a single serverless deployment — API routes
and database — with no separate realtime infrastructure to operate.

## Tech Stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js + TypeScript |
| Database | Neon Postgres + Drizzle ORM |
| Authentication | Better Auth (email + password with OTP verification, Google OAuth) |
| Email | Gmail SMTP (verification codes, password reset) |
| Notifications | Firebase Cloud Messaging |
| Mobile | Capacitor (Android) |
| Hosting | Vercel |

## Getting Started

```bash
npm install
# create .env.local with the variables below
npm run db:setup    # create the tables
npm run dev         # http://localhost:3000
```

### Environment variables

| Name | Purpose |
| --- | --- |
| `DATABASE_URL` | Neon Postgres connection string |
| `BETTER_AUTH_SECRET` | Session signing secret |
| `BETTER_AUTH_URL` | Canonical app URL |
| `GMAIL_USER` / `GMAIL_APP_PASSWORD` | OTP and password-reset email (Gmail SMTP) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google sign-in (optional) |
| `FIREBASE_PROJECT_ID` / `FIREBASE_CLIENT_EMAIL` / `FIREBASE_PRIVATE_KEY` | Push notifications |

Never commit real values — `.env.local` is gitignored.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Production build |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | Lint the codebase |
| `npm run db:setup` | Create the database tables |
| `npm run cap:sync` | Sync the web build into the Android project |
