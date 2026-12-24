# AfyaFlow

Everyday health and lifestyle: guided movement, affordable local meals and physiotherapy follow-up for adults in Tanzania, in English and Kiswahili.

React 19 · Vite · TypeScript · Tailwind CSS · Express · Neon Postgres

> Prototype. Every person, clinic, price and plan in the app is fictional. Nothing here is clinical advice, and safety copy still needs local professional approval before any release.

## Run it

```bash
npm install
npm run dev
```

The web app is on http://localhost:5173 and the API on http://localhost:8787. Without a database the API answers 503 and the app runs entirely from local data (saved in the browser), so the whole prototype works offline.

## Connect Neon

1. Create a project at neon.tech and copy the pooled connection string.
2. `cp .env.example .env` and paste it as `DATABASE_URL`.
3. Create the tables and the demo records:

```bash
npm run db:seed
```

`npm run db:migrate` applies only the schema (`db/schema.sql`); both are safe to re-run.

On load the app calls `GET /api/bootstrap` and uses the saved record; each change is then written back (`PATCH /api/today`, `PUT /api/shopping`, `POST /api/reviews`, …). See `server/index.ts`.

**Before storing real data:** the API trusts the `account` sent by the browser and the sign-in screen does not send real codes. Add verified sessions and role checks first.

## Production

```bash
npm run build
npm start
```

`npm start` serves `dist/` and the API from one process.

## Where things are

| Path | What |
| --- | --- |
| `docs/screen-spec.md` | Screen-by-screen product spec the UI follows |
| `tailwind.config.js`, `src/index.css` | Design tokens and motion rules |
| `src/ui/` | Shared components (buttons, chips, tabs, dialog, day line) |
| `src/shell/` | Member, focus-flow, public and clinic layouts |
| `src/store/` | App state, persisted locally and mirrored to the API |
| `src/data/demo.ts` | Fictional routines, recipes, prices and people |
| `src/pages/` | One folder per area: public, today, move, eat, ask, recovery, progress, settings, clinic |
| `server/`, `db/` | Express API and Neon schema/seed |

## Prototype entry points

- `/` public site · `/sign-in` · `/setup` onboarding
- `/today` member app (Asha M.)
- `/demo` switch to Neema K. (recovery) or the Demo clinic workspace, simulate offline, reset data
- `/components` component reference

Kiswahili copy is an initial translation and needs review by a fluent speaker.
