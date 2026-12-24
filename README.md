# AfyaFlow

Everyday health and lifestyle: guided movement, affordable local meals and physiotherapy follow-up for adults in Tanzania, in English and Kiswahili.

React 19 · Vite · TypeScript · Tailwind CSS · Express · Neon Postgres and Object Storage · Google Gemini (prototype, Ask only)

> Prototype. Every person, clinic, price and plan in the app is fictional. Nothing here is clinical advice, and safety copy still needs local professional approval before any release.

## Run it

```bash
npm install
npm run dev
```

The web app is on http://localhost:5173 and the API on http://localhost:8787. Without a database the API answers 503 and the app runs entirely from local data (saved in the browser), so the whole prototype works offline. The sign-in screen then says it is in offline demo mode: any number and password open the prototype on that device, and nothing is checked or kept.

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
| `NODE_ENV` | development | `production` turns on Secure cookies and HSTS. |
| `DEMO_MODE` | `false` | `true` enables `POST /api/auth/demo` (sign in as a fictional seed account with no password). |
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

A mobile number and a password. There is no email sign-in and no one-time code.

- **Numbers.** +255 by default: `0712 345 678`, `712345678` and `+255 712 345 678` are the same number, stored as E.164 (`+255712345678`). Tanzanian numbers must be mobile (`6…` or `7…`); any other country needs its full `+country` form. One account per number.
- **`POST /api/auth/register`** `{ phone, password, name?, lang? }` creates a **member** account and starts a session (201). A number that already has an account answers `409 phone_taken` and the existing account is left untouched, whether or not it has a password.
- **`POST /api/auth/login`** `{ phone, password }` starts a session. A wrong password, an unknown number and an account without a password all get the same `401 invalid_credentials`, and each costs one scrypt computation, so the answer does not show which it was.
- **`POST /api/auth/change-password`** `{ currentPassword, newPassword }` needs a session and the current password (`403 wrong_password` otherwise), and revokes the account's other sessions; the one that made the change stays. The demo accounts have no password to change (`403 no_password`).
- **`POST /api/auth/logout`** revokes the current session.

**Passwords.** 8 to 128 characters, counted as people count them. No composition rules. Refused with `400 weak_password`: the phone number itself, and a list of about thirty very common passwords (`server/src/services/password.ts`). Passwords are not trimmed and are normalised to Unicode NFKC before hashing. They are hashed with scrypt from Node's `crypto` (N = 2^15, r = 8, p = 1, 16-byte random salt per password, 64-byte key; about 60 ms and 32 MB per hash) and stored as `scrypt$N$r$p$salt$hash`, so the cost can be raised in one place: a hash made with lower settings still verifies and is replaced the next time its owner signs in. Comparison is constant-time. Passwords and full phone numbers are never logged, and the hash never leaves the database (it is not in `GET /account/export`).

**Abuse limits.**

| What | Limit | Answer |
| --- | --- | --- |
| Wrong passwords in a row for one number | 5, then sign-in for that number is locked for 15 minutes, even with the right password. Kept in the database (`account_contacts.failed_attempts`, `locked_until`), so it survives restarts and holds across instances. A successful sign-in resets the count. | `429 too_many_attempts` with `Retry-After` |
| Sign-in attempts | 10 per number and 30 per IP in 10 minutes | `429 rate_limited` |
| Registrations | 5 per number and 10 per IP in an hour | `429 rate_limited` |
| Password changes | 10 per account in 15 minutes | `429 rate_limited` |

The per-number and per-IP limits are in memory, per process (see below). Set `TRUST_PROXY` so they see the real client address.

**Sessions.** A random 256-bit token in an `httpOnly`, `SameSite=Lax` cookie (`Secure` in production). The database stores only its SHA-256. Members' sessions last 30 days, clinicians' 12 hours. Signing in again revokes the session the browser held.

### What is weaker than one-time codes

- **Nothing proves that a person owns the number they register.** Anyone can create an account under any free number, including someone else's. The number is an identifier chosen by the person, not a verified contact: do not send anything sensitive to it, and do not treat it as proof of identity. `account_contacts.verified_at` is set only for numbers that were confirmed by a code before this change, and stays empty for every number registered with a password.
- **Whether a number has an account can be found out**, because registration has to say `phone_taken`. A wrong password does not show it, but the five-failure lock does (a number with no account never locks). Registration is rate-limited per IP; that slows bulk checking and does not stop a single lookup.
- **There is no self-service password recovery.** With no SMS or email there is no channel that could confirm who is asking, so there is no "forgot password" flow, and deliberately no security questions or reset-by-phone-number. A forgotten password needs an operator (below) until an SMS provider is connected. The sign-in screen says so.
- **The lockout can be used against someone**: five wrong guesses lock that number's sign-in for 15 minutes, for its owner too.

### Resetting a password (operator)

After confirming the person's identity by whatever means you trust, set a temporary password and tell them to change it in Settings → Account. The temporary password ends up in your shell history, which is one more reason it must be changed:

```bash
npx tsx -e "import('./server/src/services/password.ts').then(async (m) => console.log(await m.hashPassword(process.argv[1])))" 'a-temporary-password'
```

```sql
update account_contacts set password_hash = '<the printed scrypt$... string>', password_changed_at = now(), failed_attempts = 0, locked_until = null
where contact = '+2557XXXXXXXX';
delete from sessions where account_id = (select account_id from account_contacts where contact = '+2557XXXXXXXX');  -- sign every device out
```

To lift a lockout only: `update account_contacts set failed_attempts = 0, locked_until = null where contact = '+2557XXXXXXXX';`

### Accounts from before passwords

Migration `007_password_auth.sql` moved an existing database over. Accounts that signed in with a one-time code to a **phone** keep their number and have no password: they cannot sign in until one is set. A session that is still open can set it without a current password (Settings → Account → Set a password); otherwise an operator sets one as above. Nobody can claim such a number by registering it again. **Email** addresses were deleted from `account_contacts`, and that cannot be undone. Those accounts and their records remain, but the address was the only thing that tied them to a person: they have no way in, and an operator can restore one only for someone who can name the account id (`insert into account_contacts (account_id, contact) values ('<account id>', '+2557XXXXXXXX')`, then set a password). To see what is left without a way in: `select a.id, a.created_at from accounts a where not a.is_demo and not exists (select 1 from account_contacts k where k.account_id = a.id)`. If a database still to be migrated holds email accounts that matter, export `select account_id, contact from account_contacts where kind = 'email'` before running the migration. The `auth_codes` table was dropped.

### Accounts, roles and clinic access

Every route takes the account from the session. Nothing in a request can name another account, and a row is addressed as (account, id), so another member's activities, reminders or review requests cannot be reached at all.

**Roles.** `member` and `clinician`. Registration only ever creates members. A clinician is made by an administrator in the database:

```sql
update accounts set role = 'clinician', display_name = 'Name shown to patients' where id = '<account id>';
insert into clinic_members (clinic_id, account_id) values ('<clinic id>', '<account id>');
```

**Clinic access.** A clinic route needs a clinician session, membership of a clinic, and the patient's *active* sharing with that clinic (`clinic_shares.active`). When a member stops sharing, every route about them answers `403 sharing_not_active` with no record data, and they drop out of the clinic's lists. A clinician sees only the fields the patient chose to share. Every clinic read and write, allowed or refused, is written to `access_log`; the member can read their own entries at `GET /api/access-log`.

**Recovery plans.** One per patient. Members can only read their own (`GET /api/recovery`). Only clinicians write them: approving (`PUT /api/clinic/patients/:id/plan`) inserts a new `recovery_plan_versions` row with its `recovery_plan_exercises`, retires the previous version (kept, never overwritten) and closes the patient's open requests. Send `baseVersion` to get `409 plan_conflict` if someone else approved first.

**Demo accounts.** Asha M., Neema K. and the Demo clinic physiotherapist are seeded with no phone number and no password, so they cannot sign in the usual way. `/demo` opens them through `POST /api/auth/demo`, which exists only when `DEMO_MODE=true`. They cannot be deleted through the API.

## API

All paths are under `/api`. JSON in and out. Errors are always `{ "error": "...", "code": "..." }`. State-changing requests must send `Content-Type: application/json` and come from the app's own origin. Everything except `/health`, `/auth/register`, `/auth/login`, `/auth/logout`, `/auth/demo` and `/auth/config` needs a session.

| Area | Endpoints |
| --- | --- |
| Health | `GET /health` |
| Auth | `POST /auth/register` · `POST /auth/login` · `POST /auth/logout` · `POST /auth/change-password` (needs a session) · `POST /auth/demo` (demo mode) · `GET /auth/config` (`{ demoMode, signIn: "phone_password", passwordMin, passwordMax }`) · `GET /me` (`{ user, contact, hasPassword }`; `contact` is the masked number) |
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

`PUT` list endpoints replace the whole list in one transaction. On `PATCH /reminders/:id`, `snoozedUntil` set to a time snoozes, `null` cancels the snooze, and leaving it out keeps what is stored; `PUT` without it clears it. `POST /account/delete` erases the account in one transaction: the phone number and password hash, activity, care records, sessions, requests and the access-log entries about the person. Only a row in `deletion_log` (role and time) remains.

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

## 3D exercise guide, music and voice

Every exercise is shown by an animated 3D figure drawn in the browser with three.js (`client/src/guide/`). Nothing is downloaded for it: there are no video or audio files, so the guide also works offline and in low-data mode.

- **Where it appears:** the session player, the session preview, each assigned exercise on Recovery ("View instructions") and the library preview in the clinic programme editor. The three.js code loads only on those screens, as its own chunk of about 163 kB gzipped; the main bundle does not contain it.
- **The figure:** a stylised person built in code (`client/src/guide/character/`, on the joints in `rig.ts`): a face that blinks, looks toward the viewer and smiles, cornrows, a T-shirt, wide-leg jeans and sneakers. The character is original and is not a portrait of any real person. It uses no image, model or texture files. It is about 59,000 triangles, drawn twice a frame (once for its shadow), and its speed has not been measured on a low-end phone; "Photo and steps" remains the lighter choice.
- **Movements:** `client/src/guide/clips.ts` holds 18 keyframed movements and `catalog.ts` maps every routine step, assigned exercise and library entry to one. An exercise with no fitting movement shows no animation rather than a wrong one. Two more clips are not exercises: the figure waves once when a session preview is first opened in a visit, and lifts its arms once on the "Session saved" screen after a whole session (only where the 3D guide is in use, so nothing is downloaded for it). With reduced motion there is no wave, and the cheer is a still pose.
- **Pace:** at Normal speed a movement runs at the pace of a real, unhurried demonstration (a squat takes about 1.7 s down and 1.5 s up, the walk is 100 steps a minute), and a hold or pause the instructions name lasts as long as they say ("hold two seconds" is two seconds). The member can choose Slower (0.7×), Normal or Faster (1.3×); the choice is remembered on the device and is not sent to the account.
- **Handling the figure:** drag across the picture to turn it (it coasts a little when let go) and up or down to tilt it within limits; pinch, or hold Ctrl/⌘ and scroll, to zoom up to 2.5 times; double tap or "Reset view" to go back. A swipe up or down over the picture still scrolls the page, and a plain mouse wheel zooms only once the picture has been clicked or has focus. With the picture in focus the arrow keys turn it, + and − zoom and Home resets; the Front, Side and Rotate buttons do the same and show where the view is. A slider under the picture shows the position in the movement and names its parts ("Rise · Pause · Lower"): taking hold of it pauses and shows that moment. "Mirror view" turns the picture over for following along as in a mirror. Where the guide runs its own playback (the preview, Recovery, the clinic library) a tap on the picture pauses and plays it; in the session player only the session's own Pause does, and the slider moves the demonstration without touching the session timer.
- **What the figure is:** an illustration of the general movement. It does not see or assess the member and does not replace a demonstration from a health professional, and the screens say so. Assigned exercises add "Follow the instructions from your physiotherapist if they differ." A qualified person should review each movement before patients rely on it.
- **Music:** `client/src/lib/music.ts` makes a calm background bed and soft cue sounds with the Web Audio API. Audio opens only after the member taps to start, pauses with the session, lowers while instructions are spoken, and has its own switch and volume in the player and in Settings.
- **Spoken instructions:** `client/src/lib/speech.ts` reads each step aloud with the browser's speech synthesis, and only text that is also on screen. Kiswahili is read only by a Kiswahili voice: if the device has none, the app says so and offers English as an explicit choice.
- **Voice control:** `client/src/lib/listen.ts` and `voiceCommands.ts` use the browser's speech recognition (Chrome, Edge and Safari; not Firefox) for pause, continue, next, repeat, stop and instructions, in English and Kiswahili. It is off until the member turns it on, and the microphone stops when the session does. "Stop" opens the usual confirmation. Words such as "it hurts" or "naumia" pause the session and show the discomfort option. In Chrome the browser sends microphone audio to its own speech service; AfyaFlow records and stores no audio.
- **Fallbacks:** with reduced motion the figure holds a still pose until "Play movement" is pressed, the camera goes straight to a view instead of easing, and a drag does not coast; the slider still steps through the movement by hand. Without WebGL the member's screens fall back to the photo and written steps, and the clinic library shows a plain "not available on this device" panel.

**Not verified:** nobody has listened to the music or used spoken instructions and voice control on a real device. The checks so far drive the speech, microphone and audio APIs through stand-ins in a headless browser. Dragging, pinching and the wheel were exercised with synthetic mouse and touch input in headless Chromium, not with fingers on a phone, a trackpad or a screen reader.

## Tests

```bash
TEST_DATABASE_URL=postgresql://postgres@127.0.0.1:5432/postgres npm test
```

Integration tests (`server/test/`, `node:test` through tsx) start the real app against a real Postgres. Object storage and the AI model are replaced by in-memory fakes, so no test calls an outside service. Each test file creates its own scratch database and drops it afterwards, so the user must be allowed to create databases. On Neon, use a separate branch or project, not production.

```bash
npm run test:unit
```

Unit tests (`client/src/lib/*.test.ts`) need no database. They cover the voice-command phrases, the rules for which voice may read which language, the mapping from every exercise name to a movement, three movement checks (the bridge, the heel raise and the shoulder roll), and the pace of the movements at Normal speed: the holds the instructions name, the walking cadence, the breathing rate, a limit on how fast a hand, foot or the head may move, and that the parts the slider names ("Hold", "left") match what the figure does.

## How the web app uses the API

The app is local-first. State lives in the browser (`client/src/store`) and each change is mirrored to the API when a server session exists; with no session or no network it keeps working on local data. On load, and after sign-in, it calls `GET /api/bootstrap` and takes the signed-in account's record. Switching to a different account on the same device clears the local record first.

## Not production-ready yet

- **Phone numbers are not verified and passwords cannot be recovered without an operator.** See "What is weaker than one-time codes". Connecting an SMS provider would allow both; `server/src/services/notify.ts` is the unused sender left from one-time codes and can be the starting point, or be deleted.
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
- **Rate limits are in memory**, per process. Several instances need a shared store or an edge limiter. The five-failure sign-in lockout is the exception: it is in the database. The per-IP limits on sign-in and registration are tight for mobile networks that put many customers behind one address; loosen them, or move them to an edge that sees more than the address, before real traffic.
- **A sign-in holds one database connection while the password is checked** (about 60 ms), and the pool has five. Enough for a prototype; size the pool or move the check out of the transaction before real traffic.
- **No check against breached-password lists**, no second factor, and no notice to the account when its password changes or a sign-in fails.
- **Phone numbers are stored in clear** in `account_contacts` (sign-in looks accounts up by number). Rely on database encryption at rest, or add column encryption.
- **Clinicians are provisioned by SQL.** There is no admin interface, no second factor for clinic staff, no session list or idle timeout.
- **Correction requests and price reports have no reviewer workflow**; they are recorded with a status and wait.
- **Erasure does not reach backups** (Neon point-in-time history). Decide the retention window. Whether access-log entries about a deleted person should be erased or retained is a policy decision; today they are erased.
- **The Content-Security-Policy** served with the built app allows images and media from any https origin and inline styles; tighten it once the asset hosts are final.
- No error monitoring, no request logging beyond server errors, no load testing.
- Sign-in, account creation, the password change, the lockout, the demo entry and the offline fallback were exercised in headless Chromium against a local API and Postgres. They were not tried on real phones, with a password manager, with a screen reader, or against Neon.

## Production

```bash
npm run build
NODE_ENV=production npm run db:migrate
npm start
```

`npm start` serves `dist/` and the API from one process, so the session cookie is same-origin. Set `TRUST_PROXY` and leave `DEMO_MODE` off. `AUTH_SECRET`, `AUTH_DEV_CODES` and the `NOTIFY_*` variables are no longer read and can be removed from the environment. On SIGTERM the server finishes open requests and closes the pool.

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
| `server/src/routes/` | `auth`, `member`, `food`, `schedule`, `care`, `privacy`, `clinic`, `uploads` |
| `server/src/services/` | `auth` (phone numbers, sessions, cookie), `password` (scrypt hashing and the password rules), `access` (clinic authorisation and access log), `record` (reading records), `storage` (object storage), `notify` (unused: the one-time-code sender, kept only as a starting point for SMS) |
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
