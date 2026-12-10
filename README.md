# GGI Youth Sports

Mobile-first web app for the GGI youth sports club: event board with registration, town chat, direct messages, member profiles with AI-generated avatars, and an admin panel. React 19 + Vite 6 + Tailwind 4 on the front, Google Apps Script + Sheets as the backend.

**Design system:** see [DESIGN.md](DESIGN.md) — light-first "Playful Whistle" theme, Plus Jakarta Sans, orange brand ramp, springy motion.

## Features

- **Dashboard** — warm hero with live club stats and upcoming games
- **Events** — searchable/filterable board with capacity meters and one-tap registration (server-enforced capacity)
- **Inbox** — town chat + direct messages with unread badges and optimistic sending
- **Profile** — editable name, Avatar Studio (selfie → AI avatar), theme switcher (Light/Dark/System — light is the default), account deletion
- **Setup wizard** — animated 3-step guided account creation ending in the Avatar Studio
- **Admin** — event creation, member roles, security passcode (role-gated)

## Architecture

```
Browser (this repo)  ──POST──▶  Google Apps Script Web App  ──▶  Google Sheets (database)
                                     │
                                     └──▶ OpenRouter Image API  (Avatar Studio)
```

- `src/services/gasService.ts` — single backend client; session persists in `localStorage`
- `Code.gs` — the entire backend: paste into script.google.com and deploy as a Web app (Execute as: Me · Access: Anyone). `setupSheets()` self-heals the database schema.
- `gas-backend.js` — mirror of `Code.gs` kept in sync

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
2. Deploy → New deployment → **Web app** → Execute as: Me · Who has access: Anyone.
3. Copy the `/exec` URL into `.env.local` / Vercel env.
4. *(Optional, for Avatar Studio)* Project Settings → Script Properties → add `OPENROUTER_API_KEY`. Verify any time with `GGI Sports → Run diagnostics` in the editor menu.

## Regenerating the backend mirror

After editing `Code.gs`, copy it over `gas-backend.js` so both stay identical.
