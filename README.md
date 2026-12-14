# GGI Youth Sports

Mobile-first web app for the GGI youth sports club with an event board, registration, town chat, direct messages, member profiles, and an admin panel. React 19 + Vite 6 + Tailwind 4 on the front, Google Apps Script + Sheets as the backend.

**Design system:** see [DESIGN.md](DESIGN.md) — light-first "Playful Whistle" theme, Plus Jakarta Sans, orange brand ramp, springy motion.

## Features

- **Dashboard** — warm hero with live club stats and upcoming games
- **Events** — searchable/filterable board with capacity meters and one-tap registration (server-enforced capacity)
- **Inbox** — town chat and direct messages with searchable emoji, team stickers, tap reactions, and per-conversation send queues. Drafts and pending sends stay in memory while the app is open.
- **Profile** — editable name, six free team mascots, optional AI selfie avatars, theme switcher (Light/Dark/System — light is the default), account deletion
- **Setup wizard** — animated 3-step guided account creation ending in the Avatar Studio
- **Admin** — event creation, member roles, security passcode (role-gated)

## Architecture

```
Browser (this repo)  ──POST──▶  Google Apps Script Web App  ──▶  Google Sheets (database)
                                     │
                                     └──▶ OpenRouter Image API  (optional selfies only)
```

- `src/services/gasService.ts` — single backend client; session persists in `localStorage`
- `Code.gs` — the entire backend: paste into script.google.com and deploy as a Web app (Execute as: Me · Access: Anyone). `setupSheets()` self-heals the database schema.

## Run locally

1. `npm install`
2. `.env.local`:
   ```
   NEXT_PUBLIC_GAS_WEB_APP_URL=https://script.google.com/macros/s/…/exec
   ```
3. `npm run dev` → http://localhost:3000

## Deploy to Vercel

1. Import the repo into Vercel (framework preset: **Vite** — detected automatically).
2. Set the environment variable:
   | Name | Value |
   |---|---|
   | `NEXT_PUBLIC_GAS_WEB_APP_URL` | your Apps Script `/exec` URL |
3. Deploy. `vercel.json` rewrites all routes to the SPA while `privacy.html`, `terms.html`, and `support.html` remain served as static files.

> The OpenRouter key (`OPENROUTER_API_KEY`) is **never** needed in Vercel — it lives only in the Apps Script project's Script Properties.

## Backend setup (once)

1. Create a new project at [script.google.com](https://script.google.com), paste `Code.gs`, run `setup()` once.
   *(A brand-new club must first replace `DB_SPREADSHEET_ID` in `Code.gs` with its own database's ID.)*
2. Deploy → New deployment → **Web app** → Execute as: Me · Who has access: Anyone.
3. Copy the `/exec` URL into `.env.local` / Vercel env.
4. *(Optional, for paid selfie generation)* Project Settings → Script Properties → add `OPENROUTER_API_KEY`. Ready-made mascots and initials work without this key.

For an existing club, update the web app with the latest `Code.gs` before publishing the frontend. Use Deploy → Manage deployments → Edit → New version → Deploy to keep the same URL. The `setPresetAvatar` action saves a bundled image path in the existing avatar column. On the first request, Apps Script adds the reactions header to column G of Messages and column F of DirectMessages. Keep these columns available. New clients reuse the same message ID on retry so a lost response doesn't create a second message.
