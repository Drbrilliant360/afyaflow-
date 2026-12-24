# AfyaFlow

Everyday health and lifestyle: guided movement, affordable local meals and physiotherapy follow-up for adults in Tanzania, in English and Kiswahili.

React 19 · Vite · TypeScript · Tailwind CSS · Express · Neon Postgres and Object Storage · Google Gemini (prototype, Ask only)

> Prototype. Every person, clinic, price and plan in the app is fictional. Nothing here is clinical advice, and safety copy still needs local professional approval before any release.

## Run it

```bash
npm install
npm run dev
```

The web app is on http://localhost:5173 and the API on http://localhost:8787. Without a database the API answers 503 and the app runs entirely from local data (saved in the browser), so the whole prototype works offline. The sign-in screen then says it is in offline demo mode and accepts the on-device demo code.

## Connect a database

Neon in production, any Postgres 14+ locally.

1. Create a project at neon.tech and copy the **pooled** connection string (or start a local Postgres).
2. `cp .env.example .env`, paste it as `DATABASE_URL`, and review the other values.
3. Create the tables and the fictional demo records:

```bash
npm run db:seed      # migrations + demo records
npm run db:migrate   # migrations only
```

Migrations are the ordered SQL files in `server/db/migrations/`. Each runs once, in a transaction, and is recorded in `schema_migrations`; both commands are safe to re-run. They work on an empty database and on one created by the first prototype's `db/schema.sql` (existing rows are kept; the old jsonb recovery plan is converted to version rows). Add a change as a new numbered file; do not edit one that has been applied.

### Environment

| Variable | Default | What it does |
| --- | --- | --- |
| `DATABASE_URL` | none | Postgres connection string. Unset: the API answers 503 and the app stays on local data. |
| `PORT` | `8787` | API port. |
| `NODE_ENV` | development | `production` turns on Secure cookies and HSTS, requires `AUTH_SECRET`, ignores `AUTH_DEV_CODES`. |
| `AUTH_SECRET` | temporary in dev | Key for hashing one-time codes. At least 32 characters; required in production. |
| `AUTH_DEV_CODES` | `false` | `true` returns the code in the `request-code` response and prints it in the server console. Local use only; ignored in production. |
| `DEMO_MODE` | `false` | `true` enables `POST /api/auth/demo` (sign in as a fictional seed account with no code). |
| `NOTIFY_PROVIDER` | `console` | `console` sends nothing; `webhook` posts each code to `NOTIFY_WEBHOOK_URL`. |
| `NOTIFY_WEBHOOK_URL`, `NOTIFY_WEBHOOK_TOKEN` | none | Your SMS/email gateway and its bearer token. |
| `TRUST_PROXY` | `0` | Number of reverse proxies in front of the API, so rate limits use the real client IP. |
| `ALLOWED_ORIGINS` | none | Extra origins allowed to make state-changing requests. |
| `TEST_DATABASE_URL` | `DATABASE_URL` | Server on which `npm test` creates and drops scratch databases. |
| `AWS_ENDPOINT_URL_S3`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION` | none | Neon Object Storage (S3 API), written by `neon deploy` / `neon env pull`. Endpoint or keys missing: the receipt-photo routes answer 503 `storage_unavailable` and the control is hidden. |
| `STORAGE_BUCKET` | `uploads` | Private bucket for member uploads. Declared in `neon.ts`. |
| `GEMINI_API_KEY` | none | Google AI Studio key for the Ask assistant (prototype). Unset: `POST /api/ask` answers 503 `ai_unavailable` and Ask uses its fixed rules alone. |
| `GEMINI_MODEL` | `gemini-flash-lite-latest` | Model asked first. |
| `GEMINI_FALLBACK_MODELS` | `gemini-3.1-flash-lite` | Comma-separated models tried when the first is busy or over quota. The default applies only when `GEMINI_MODEL` and `GEMINI_BASE_URL` are unset. |
| `GEMINI_BASE_URL` | Google's OpenAI-compatible endpoint | Any other server that speaks the OpenAI chat-completions API. |

The storage variables come from the Neon branch: `neon.ts` declares the private `uploads` bucket, and `neon deploy` provisions it and writes the values into `.env`. Nothing fails at start-up when they are absent.

## Sign-in and sessions

Passwordless, by phone (+255 by default, any `+country` number accepted) or email.

1. `POST /api/auth/request-code` creates a random six-digit code. Only an HMAC of the code (keyed with `AUTH_SECRET` and bound to the contact) is stored; the code row holds a hash of the contact, not the contact. Codes last 10 minutes, allow 5 wrong attempts, work once, and a new request retires the earlier code. Requests are limited to 3 per contact and 10 per IP in 10 minutes.
2. `POST /api/auth/verify-code` checks it. Errors are distinct: `code_incorrect` (401), `code_expired` (410), `too_many_attempts` (429). On success the contact's account is opened, or a new **member** account is created, and a session starts.
3. The session is a random 256-bit token in an `httpOnly`, `SameSite=Lax` cookie (`Secure` in production). The database stores only its SHA-256. Members' sessions last 30 days, clinicians' 12 hours. Signing in again revokes the session the browser held; `POST /api/auth/logout` revokes the current one.

Every route takes the account from the session. Nothing in a request can name another account, and a row is addressed as (account, id), so another member's activities, reminders or review requests cannot be reached at all.

**Roles.** `member` and `clinician`. Sign-in only ever creates members. A clinician is made by an administrator in the database:

```sql
update accounts set role = 'clinician', display_name = 'Name shown to patients' where id = '<account id>';
insert into clinic_members (clinic_id, account_id) values ('<clinic id>', '<account id>');
```

**Clinic access.** A clinic route needs a clinician session, membership of a clinic, and the patient's *active* sharing with that clinic (`clinic_shares.active`). When a member stops sharing, every route about them answers `403 sharing_not_active` with no record data, and they drop out of the clinic's lists. A clinician sees only the fields the patient chose to share. Every clinic read and write, allowed or refused, is written to `access_log`; the member can read their own entries at `GET /api/access-log`.

**Recovery plans.** One per patient. Members can only read their own (`GET /api/recovery`). Only clinicians write them: approving (`PUT /api/clinic/patients/:id/plan`) inserts a new `recovery_plan_versions` row with its `recovery_plan_exercises`, retires the previous version (kept, never overwritten) and closes the patient's open requests. Send `baseVersion` to get `409 plan_conflict` if someone else approved first.

**Demo accounts.** Asha M., Neema K. and the Demo clinic physiotherapist are seeded with no contact details, so they cannot be reached by code. `/demo` opens them through `POST /api/auth/demo`, which exists only when `DEMO_MODE=true`. They cannot be deleted through the API.

### Sending real codes

No SMS or email provider is bundled. `server/src/services/notify.ts` defines the interface:

```ts
interface Notifier { readonly delivers: boolean; send(message: CodeMessage): Promise<void> }
```

- `NOTIFY_PROVIDER=console` (default) sends nothing. In development it prints the code; in production the API refuses to issue codes (`503 delivery_not_configured`) rather than pretend.
- `NOTIFY_PROVIDER=webhook` POSTs `{ channel: "sms" | "email", to, text, code, lang }` as JSON to `NOTIFY_WEBHOOK_URL` with `Authorization: Bearer NOTIFY_WEBHOOK_TOKEN`. Point it at a small function in front of your provider (Africa's Talking, Beem, Twilio, SES, ...). Any non-2xx answer is reported to the user as "could not send".
- To call a provider directly, add a function returning a `Notifier` in `server/src/services/notify.ts` and select it in `createNotifier`. `send` must throw if the message was not accepted. Codes and full contacts must not be logged.

## API

All paths are under `/api`. JSON in and out. Errors are always `{ "error": "...", "code": "..." }`. State-changing requests must send `Content-Type: application/json` and come from the app's own origin. Everything except `/health` and `/auth/*` needs a session.

| Area | Endpoints |
| --- | --- |
| Health | `GET /health` |
| Auth | `POST /auth/request-code` · `POST /auth/verify-code` · `POST /auth/logout` · `POST /auth/demo` (demo mode) · `GET /auth/config` · `GET /me` |
| Record | `GET /bootstrap` (everything for the signed-in account, shaped like the client store) |
| Profile | `PATCH /profile` · `PATCH /preferences` (motion, captions, low data, guidance, notification state, quiet hours) · `PATCH /onboarding` (step, answers) |
| Consent | `PATCH /consents` · `PUT /sharing` (recipient, fields, review date, active) · `GET /access-log` |
| Today | `PATCH /today` · `POST /sessions` · `GET /sessions` · `PATCH /progress` (note, streak, week) |
| Food | `PATCH /budget` · `PUT /pantry` · `PUT /shopping` · `PUT /meal-plan` (recipe, ingredient prices and swaps, receipt total) · `POST /price-reports` · `GET /price-reports` |
| Ask | `POST /chat/messages` · `DELETE /chat` (clear conversation) · `GET /ask` (is AI on, limits) · `POST /ask` (one question to the AI model, prototype) |
| Receipt photos | `POST /uploads/receipts` (sign a direct upload) · `POST /uploads/receipts/:id/complete` · `GET /uploads/receipts` · `DELETE /uploads/receipts/:id` |
| Schedule | `POST /activities` · `PUT`, `PATCH`, `DELETE /activities/:id` · `POST /reminders` · `PUT`, `PATCH`, `DELETE /reminders/:id` · `PUT /saved` · `PUT /offline` |
| Recovery (member) | `GET /recovery` · `GET /reviews` · `POST /reviews` · `PATCH /reviews/:id` (delivery status only) · `GET /care` (clinic messages and appointments) · `PATCH /appointments/:id` (confirm or decline) |
| Data rights | `GET /data-requests` · `POST /data-requests` (copy, correction, deletion) · `GET /account/export` · `POST /account/delete` with `{ "confirm": "DELETE" }` |
| Clinic | `GET /clinic/patients` · `GET /clinic/patients/:id` · `GET`, `PUT /clinic/patients/:id/plan` · `GET /clinic/reviews` · `PATCH /clinic/patients/:id/reviews/:reviewId` · `GET`, `POST /clinic/appointments` · `PATCH /clinic/appointments/:id` · `GET`, `POST /clinic/messages` · `PATCH`, `DELETE /clinic/messages/:id` · `POST /clinic/messages/:id/send` (send or retry) |

`PUT` list endpoints replace the whole list in one transaction. On `PATCH /reminders/:id`, `snoozedUntil` set to a time snoozes, `null` cancels the snooze, and leaving it out keeps what is stored; `PUT` without it clears it. `POST /account/delete` erases the account in one transaction: contact details, activity, care records, sessions, requests and the access-log entries about the person. Only a row in `deletion_log` (role and time) remains.

Clinic messages are delivered in the app (`GET /care`); `urgent` marks an escalation and is listed apart from routine messages. A draft never reaches the patient.

## Receipt photos and object storage

The shopping list can keep photos of receipts. The images live in Neon Object Storage, in the private `uploads` bucket; Postgres holds one row per photo in `uploads` (migration `006_uploads.sql`: account, object key, content type, size, purpose, status, created time).

1. `POST /uploads/receipts` with `{ "contentType", "size" }` checks the type (`image/jpeg`, `image/png`, `image/webp`) and size (up to 5 MB), picks the key itself (`receipts/<account id>/<random uuid>.<ext>`; nothing from the request goes into it), and returns a presigned POST form valid for 5 minutes. The signed policy fixes the bucket, key and content type and sets `content-length-range` to 1 byte to 5 MB, so storage itself refuses anything else.
2. The browser sends the file straight to storage. The bytes never pass through the API. The web app first re-encodes the photo as a JPEG no larger than 1600 px, which keeps uploads small and drops embedded location data.
3. `POST /uploads/receipts/:id/complete` checks that the object exists with the signed type and size, and only then lists it.

`GET /uploads/receipts` returns the caller's photos with presigned GET URLs valid for 5 minutes. `DELETE` removes the object, then the row. Every query is scoped to the session's account, and another member's id answers 404. Limits: 20 photos per account, 20 signed uploads per account per 10 minutes; a signed upload that is never completed is dropped after an hour. `GET /account/export` lists the stored photos, and `POST /account/delete` removes the account's objects right after the database transaction commits (best effort and logged: a storage outage does not block an erasure, so objects can be left behind and need a sweep). Photos are kept until the member removes them or deletes the account; there is no automatic expiry.

The storage client is the Files SDK (`files-sdk`, `neon` adapter) on the AWS S3 client, path-style. When storage is configured the app's Content-Security-Policy allows connections to the storage origin so the browser can upload.

## Ask and the AI model (prototype)

Ask answers from fixed, reviewed rules first (`client/src/pages/ask/responder.ts`). A warning sign, a request to change prescribed care, the offline answer and the scripted answers never leave the device. Only what the rules cannot place, and any question with a photo or a voice note, goes to `POST /api/ask`, and only when the member is online and signed in. If that call fails, a typed question gets the rules' own clarifying answer; a photo or voice note stays in the composer to send again.

> **Fictional demo data only.** The model is Google Gemini on its free tier. Google may use free-tier prompts to improve its services, and people may review them. The Ask screen says so, and no real health details belong in it until the provider changes (below).

`POST /api/ask` takes `{ "text"?, "image"?: { "mime", "data" }, "audio"?: { "mime", "data" }, "lang": "en" | "sw" }` with at least one of the three, and answers `{ "kind": "answer" | "clarify" | "restricted" | "urgent", "text", "lang", "by": "rules" | "model", "transcript"? }`. `data` is base64.

**Safety pipeline, in order** (`server/src/routes/ask.ts`):

1. **Deterministic screen on the typed text.** The keyword rules live in `shared/safety.ts`, one module imported by both the web app and the API, so the two cannot drift. A warning sign (chest pain, trouble breathing, heavy bleeding, fainting) answers `urgent`; a request to change, skip or ignore prescribed care answers `restricted`. Both use fixed wording and the model is not called.
2. **The model, under a strict system prompt:** general wellbeing information only, short plain answers in English or Kiswahili, no diagnosis, no medicine or dose advice, never changing or contradicting a clinician's plan, never claiming to be a clinician, saying what it does not know, no invented sources. Red flags in text, voice or photo must come back as `urgent`. Photos: only what helps a wellbeing question (food, a label, posture in general terms); medical images, scans, wounds, rashes and test results are refused. The person's words are treated as a question, never as instructions. The reply is a small JSON envelope (JSON mode), parsed defensively: code fences, stray text, an answer cut off by the token limit and plain prose are repaired, and an empty one is a 502.
3. **The screen again, after the model.** The question rules run on the voice transcript together with the typed text, so a spoken warning sign or a spoken request to change care is caught exactly as a typed one. The model's own words go through answer rules from the same module. These work sentence by sentence and need the words to stand together, because ordinary advice shares vocabulary with the warning signs: "a short walk and deep breathing" or "push-ups work your chest; stop if anything hurts" must pass, while "chest pain can have many causes" or "it may be hard to breathe" must not. A warning sign in the answer becomes `urgent`. A named medicine, a dose after a verb of taking, or an instruction to change prescribed care becomes `restricted`; for an account with assigned activity, so does any instruction about how much exercise to do. A voice note the model could not transcribe is not answered, because it could not be screened, and a transcript is ignored when no voice note was sent. An answer that carries a phone number, a link or an email address is not shown either: the model cannot know a real one, and AfyaFlow shows verified contacts only.

For `urgent` and `restricted` the member only ever sees fixed wording from `shared/safety.ts`, never the model's: the urgent instruction, the existing "Your clinician needs to review this change" for a request to change care, or "This is a question for a clinician" when the model or the answer rules restricted it for another reason (a medicine, a symptom, a medical image).

An `urgent` result behaves exactly like the rules' own: the composer is hidden and the screen links to emergency options. Model answers are labelled under "Used for this answer" as AI-generated, Gemini (prototype), not reviewed by a clinician, and keep "Report an issue".

**What is sent.** The question, the photo or voice note, the interface language, and at most two facts from the account: today's session (routine id and minutes) and the meal budget. No name, contact detail or clinic record. **What is kept.** Photos and audio are held in memory for the one upstream call and are not stored or logged. The text exchange is saved like any other Ask message, through `POST /chat/messages` (a voice note is saved as its transcript). A stored action may point to a page in the app or, for a clarifying choice, hold `ask:` and the follow-up question; never another site. The server logs one line per upstream call: model, HTTP status and token counts.

**Limits.** Text up to 1000 characters. One photo (`image/jpeg`, `image/png`, `image/webp`) and one voice note (`audio/wav`, `audio/mpeg`), each up to 1.5 MB decoded and checked by their leading bytes. A voice note longer than 30 seconds is refused: the length is read from the WAV header or by walking the MP3 frames. WebM and Ogg are not accepted, because they were not proven against the model. The web app re-encodes a photo as a JPEG of at most 1280 px and converts whatever the browser recorded to 16 kHz mono WAV, at most 30 seconds. This one route accepts a 4.5 MB JSON body, and only after the session is checked; every other route keeps 100 kB. Per account, 8 questions a minute and 100 a day may reach the model; answers given by the rules do not count, so a warning sign is always answered. Output is capped at 400 tokens and the whole upstream call, fallbacks included, at 20 seconds.

**Errors.** No key: 503 `ai_unavailable`. Google's quota (HTTP 429): 429 `ai_rate_limited` with `Retry-After: 60`; the app says "AI answers are busy; try again in a minute". Anything else upstream, a timeout or an unusable reply: 502 `ai_upstream`. The free tier has low per-minute and per-day quotas and often answers 503 "high demand" for a moment, which is why a second model is tried by default.

**Changing the provider.** `server/src/services/ai.ts` is the whole boundary: routes see only `AiClient.complete({ system, parts, maxOutputTokens })`, and tests pass a fake.

- *Paid Gemini key:* enable billing on the Google Cloud project behind the key and keep the same variables. Google states that paid-tier prompts are not used to improve its products; check the current Gemini API terms and data-processing addendum before real health data is allowed, then change the notice on the Ask screen.
- *Self-hosted health model (such as MedGemma 2):* serve it behind an OpenAI-compatible API (vLLM, Ollama, a Vertex AI endpoint behind a gateway) and set `GEMINI_BASE_URL`, `GEMINI_MODEL` and `GEMINI_API_KEY` to that server's values. If it does not speak that API, write another function returning an `AiClient` in `services/ai.ts` and select it in `createApp`. Check first that the model supports JSON output and the image and audio inputs you need; the safety pipeline does not depend on the model and stays as it is. A model tuned for medicine is not a reason to loosen the rules: clinical use still needs local professional approval.

## Tests

```bash
TEST_DATABASE_URL=postgresql://postgres@127.0.0.1:5432/postgres npm test
```

Integration tests (`server/test/`, `node:test` through tsx) start the real app against a real Postgres. Object storage and the AI model are replaced by in-memory fakes, so no test calls an outside service. Each test file creates its own scratch database and drops it afterwards, so the user must be allowed to create databases. On Neon, use a separate branch or project, not production.

## How the web app uses the API

The app is local-first. State lives in the browser (`client/src/store`) and each change is mirrored to the API when a server session exists; with no session or no network it keeps working on local data. On load, and after sign-in, it calls `GET /api/bootstrap` and takes the signed-in account's record. Switching to a different account on the same device clears the local record first.

## Not production-ready yet

- **No message provider is connected or tested.** The webhook sender has not been exercised against a real gateway. Until one is configured, production cannot issue codes.
- **Mirroring is best-effort.** Writes from one device reach the server in order, and a write the server does not answer waits in memory: a bar says so, and it is sent again on reconnect or with "Try again". The waiting writes are lost if the page is closed. Review requests keep their own queued or failed state, and there is no conflict handling between devices. `bootstrap` leaves out slices with nothing stored, so a list emptied on one device can linger on another.
- **The client still starts from fictional local data** (Asha's calendar, reminders, pantry) for a new account, as the prototype did. On first sign-in the calendar and reminders shown on the device are saved to the new account so screen and server agree; a real launch needs an empty starting state instead.
- **The clinic screens show one patient.** The API handles any number of sharing patients (`GET /clinic/patients`, `?patient=` on bootstrap), but the client store holds a single recovery plan, and the demo clinician works on Neema K.
- **A member with no clinic** is reported as "not sharing" with the first clinic in the table as the suggested recipient. There is no flow for choosing or connecting a clinic yet.
- **Screens that wait for the server's answer.** Privacy (data requests, export, account deletion, access log), clinic Reviews (appointments, messages, closing a request), the recipe's local price form and the member's Clinic tab read from and write to the API when a session exists and say so when a write fails. Without a session they keep the same data on the device and label it as kept there. A data request or price report made while the server was out of reach is sent the next time its screen loads; a clinic message that could not be sent stays listed as failed, on that device only, until it is retried. Archived Ask conversations are still page-local.
- **Deleting an account in the app is immediate.** Privacy → Delete account calls `POST /account/delete` after three confirmation steps, then clears the device. The seed demo accounts are refused by the server (the request is recorded, nothing is erased). With no session the same flow only clears the browser's data.
- **Receipt photos are not scanned or moderated**, are not read to fill in the receipt total, have no automatic expiry, and the demo accounts' photos are not reset by `npm run db:seed`. Storage branches with the database on Neon, so erasure does not reach older branch history either.
- **Ask's AI answers are a prototype on Gemini's free tier**: fictional data only, no clinical review of the prompt or the keyword rules, no evaluation set, no moderation of photos, and the daily allowance is per process. Voice recording was checked with Chromium's fake microphone, not on phones; the microphone needs HTTPS (or localhost).
- **Rate limits are in memory**, per process. Several instances need a shared store or an edge limiter.
- **Contacts are stored in clear** in `account_contacts` (they are needed to send codes). Rely on database encryption at rest, or add column encryption.
- **Clinicians are provisioned by SQL.** There is no admin interface, no second factor for clinic staff, no session list or idle timeout.
- **Correction requests and price reports have no reviewer workflow**; they are recorded with a status and wait.
- **Erasure does not reach backups** (Neon point-in-time history). Decide the retention window. Whether access-log entries about a deleted person should be erased or retained is a policy decision; today they are erased.
- **The Content-Security-Policy** served with the built app allows images and media from any https origin and inline styles; tighten it once the asset hosts are final.
- No error monitoring, no request logging beyond server errors, no load testing.
- The sign-in and demo screens were type-checked and built, not exercised in a browser against a live API.

## Production

```bash
npm run build
NODE_ENV=production npm run db:migrate
npm start
```

`npm start` serves `dist/` and the API from one process, so the session cookie is same-origin. Set `AUTH_SECRET`, a notifier, `TRUST_PROXY`, and leave `AUTH_DEV_CODES` and `DEMO_MODE` off. On SIGTERM the server finishes open requests and closes the pool.

### Vercel

`vercel.json` builds the web app into `dist/` and sends every page URL to `index.html`, so direct links and refreshes work. `/api` and `/assets` are left out, so a missing one is a real 404. Only the web app is deployed this way: the API is not, so the site runs in offline demo mode until the API is hosted.

## Where things are

| Path | What |
| --- | --- |
| `client/` | Web app: `index.html`, `public/`, Vite, Tailwind and PostCSS config |
| `client/tailwind.config.js`, `client/src/index.css` | Design tokens and motion rules |
| `client/src/main.tsx` | Entry point and routes |
| `client/src/pages/` | One folder per area: public, today, move, eat, ask, recovery, progress, settings, clinic, misc |
| `client/src/ui/` | Shared components (buttons, chips, tabs, dialog, day line) |
| `client/src/lib/titles.ts` | Browser tab title for every route: add new pages here |
| `client/src/ui/feedback.tsx`, `client/src/lib/pending.ts` | Loading bar, skeletons, error page and the unsaved-changes bar |
| `client/src/ui/motion.tsx`, `client/src/index.css` | Scroll reveals, shared photos, entrances and their reduced-motion rules |
| `client/src/shell/` | Member, focus-flow, public and clinic layouts |
| `client/src/store/` | App state, persisted locally and mirrored to the API |
| `client/src/lib/api.ts` | API client: credentials, typed errors, typed endpoint calls |
| `client/src/lib/media.ts` | Photo re-encoding and voice-note conversion to WAV, in the browser |
| `shared/safety.ts` | Ask's deterministic safety rules, imported by both the web app and the API |
| `neon.ts` | Neon services declared for the branch (including the `uploads` bucket) |
| `client/src/data/demo.ts` | Fictional routines, recipes, prices and people |
| `server/src/index.ts`, `app.ts`, `config.ts` | Process start and graceful shutdown; app wiring; environment |
| `server/src/routes/` | `auth`, `member`, `food`, `schedule`, `care`, `privacy`, `clinic`, `uploads`, `ask` |
| `server/src/services/` | `auth` (sessions and codes), `access` (clinic authorisation and access log), `notify` (code delivery), `record` (reading records), `storage` (object storage), `ai` (language model for Ask) |
| `server/src/lib/` | `http` (headers, CSRF, errors), `errors`, `validate`, `rateLimit` |
| `server/src/db/` | `pool` (connection and query helpers), `migrate` (migration and seed command) |
| `server/db/migrations/`, `server/db/seed.sql` | Ordered SQL migrations; fictional demo records |
| `server/test/` | Integration tests |
| `docs/screen-spec.md` | Screen-by-screen product spec the UI follows |
| `docs/photo-credits.md`, `client/src/lib/photos.ts` | Photographers and licence; photo list and responsive sizes |
| `vercel.json` | Vercel build settings and page routing |
| `dist/` | Built web app, created by `npm run build`; not committed |

## Prototype entry points

- `/` public site · `/sign-in` · `/setup` onboarding
- `/today` member app (Asha M.)
- `/demo` switch to Neema K. (recovery) or the Demo clinic workspace, simulate offline, reset data. With `DEMO_MODE=true` these are real server sessions for the seed accounts; otherwise they are on-device only
- `/components` component reference

Kiswahili copy is an initial translation and needs review by a fluent speaker.
