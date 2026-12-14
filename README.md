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
2. To override the bundled GGI deployment, set the project environment variable below for Production. Leave it unset to use the bundled URL.
   | Name | Value |
   |---|---|
   | `NEXT_PUBLIC_GAS_WEB_APP_URL` | your Apps Script `/exec` URL |
3. Redeploy after changing this variable. Vite includes the URL at build time.

> The OpenRouter key (`OPENROUTER_API_KEY`) is **never** needed in Vercel — it lives only in the Apps Script project's Script Properties.

## Apps Script setup

1. Replace the existing GGI project's `Code.gs` with this file and save. Keep the club's existing spreadsheet ID. Set the database spreadsheet's General access to **Restricted**. The deployment owner needs edit access to that spreadsheet.
2. Use **Deploy → Manage deployments → Edit → New version → Deploy** on the deployment the app calls. For a new deployment choose **Web app**, execute as **Me**, access **Anyone**, and authorize when prompted. Update the app URL if it changes.
3. Open the deployment's `/exec` URL. The first GET or POST creates missing tabs and headers, including `Avatars` and both reaction columns. The optional `setup()` function forces another check. Conflicting headers stop setup to protect existing data. Run `diagnose()` for a read-only report.
4. Check for `"database":"ready"`, `avatarsSheet` and `setPresetAvatar` in the response. Compare the version with `BACKEND_VERSION` in the editor. A generic "Backend is running" response comes from a release without this version check.
5. For paid selfie generation only, set `OPENROUTER_API_KEY` in Apps Script project properties. Ready-made mascots and initials work without this key.

The first upgrade copies mascot paths and HTTPS image links from the old `Users.avatarUrl` column to `Avatars` once. Existing avatar rows take precedence. The original column remains as a backup. Each choice updates the same row by `userId`, with an `avatarUrl` and `updatedAt`. A reset clears the URL. Account deletion removes the row. The app bundles the mascot images and optional generated images remain in Drive.

If a mascot save returns `Unknown action: setPresetAvatar`, compare the running deployment with the app's configured URL. Updating spreadsheet headers cannot add a missing action to a previously deployed script.
