# Mini CRM

A simple, first CRM for micro-businesses (2-5 person teams).

## Status

Early development. Auth, teams, contacts, a shared inbox, and text replies work. Incoming WhatsApp messages are saved from the Meta Cloud API webhook. Photos, videos, voice notes, and files can be opened in the thread. The owner can connect a WhatsApp number from the Team page when Embedded Signup is configured, and inviting a teammate sends them a sign-in email.

## MVP Progress

- [x] Auth and team invite
- [x] Fixed lead stages: New, In Talks, Won, Lost
- [x] Notes and tags
- [x] Search and filter
- [x] Contact assignee
- [x] WhatsApp: receive messages (webhook, auto-logged)
- [x] Auto-created contacts from incoming messages
- [x] WhatsApp: send text replies
- [x] Shared team inbox (chat view with live updates)
- [x] Open photos, videos, voice notes, and files customers send
- [x] Connect a WhatsApp number from the Team page (Embedded Signup)
- [x] Follow-up reminders
- [x] Quick reply templates
- [ ] Send images or documents

Apply the SQL migrations before opening files or connecting a number from the Team page (see [Database](#database)).

## Stack

- Frontend: Next.js 16, TypeScript, Tailwind (PWA planned)
- Backend: Python, FastAPI (webhook + API service)
- Database/Auth/Realtime: Supabase (PostgreSQL)
- Jobs: BullMQ + Redis (planned)
- WhatsApp: Meta Cloud API (receive, send text, open inbound files)
- Payments: Razorpay (planned)

## Structure

```
apps/
  web/        Next.js frontend
  api/        Python FastAPI backend and WhatsApp webhook service
packages/
  shared/     Shared types and utilities
supabase/
  migrations/ SQL migrations
docs/         Product and technical notes
```

## Getting Started

### Prerequisites

- Node.js 20+ (web app)
- Python 3.11+ (API)
- A Supabase project

### 1. Environment variables

Copy `.env.example` to `.env` in the repo root and fill in the Supabase values. The API (`apps/api`) reads this file. The WhatsApp values are only needed for the webhook (see [WhatsApp setup](#5-whatsapp-setup-optional)). Redis and Razorpay aren't used yet.

The web app reads its own `apps/web/.env.local`:

```
NEXT_PUBLIC_SUPABASE_URL=<same as SUPABASE_URL>
NEXT_PUBLIC_SUPABASE_ANON_KEY=<same as SUPABASE_ANON_KEY>
API_URL=http://127.0.0.1:4000
```

`API_URL` is how the web app reaches the FastAPI server when someone sends a WhatsApp reply. It is not exposed to the browser.

Both env files are git-ignored.

### 2. Database

Link the Supabase CLI to your project and apply the migrations:

```bash
npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase db push --remote
```

### 3. Supabase Auth settings

In the Supabase dashboard:

- **Authentication → URL Configuration:** set Site URL to `http://localhost:3000`.
- **Email confirmation:** either turn off "Confirm email" (Authentication → Providers → Email) for local development, or change the link in the Confirm signup email template to:

  ```
  {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email
  ```

### 4. Run

Web app:

```bash
cd apps/web
npm install
npm run dev
```

Open http://localhost:3000.

API (only needed for WhatsApp):

```bash
cd apps/api
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python -m uvicorn app.main:app --reload --port 4000
```

On macOS or Linux, use `.venv/bin/python` instead of `.venv\Scripts\python`. The API listens on http://localhost:4000.

The API refuses to start if `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `WHATSAPP_VERIFY_TOKEN` or `WHATSAPP_APP_SECRET` is missing from `.env`. Reply drafts, summaries, follow-ups, file readings, stage and tag suggestions, quick-reply matches, and the home guide also need `OPENAI_API_KEY`. The API still starts without it; those buttons then explain that the key is missing.

### 5. WhatsApp setup (optional)

This connects Meta's free test number so incoming messages show up in the CRM.

**Meta side**

1. At [developers.facebook.com](https://developers.facebook.com), create an app with the **Connect with customers through WhatsApp** use case and link your Meta business portfolio.
2. In the WhatsApp use case, claim the test number. Copy the **Phone number ID** and **WhatsApp Business Account ID**, and add your own phone as a verified recipient.
3. Copy the **App Secret** from App settings → Basic.

**`.env`**

```
SUPABASE_SERVICE_ROLE_KEY=      # Supabase → Project Settings → API keys (secret)
WHATSAPP_APP_SECRET=            # Meta Developer App Secret
WHATSAPP_VERIFY_TOKEN=          # Any text
WHATSAPP_PHONE_NUMBER_ID=       # Developer App Phone ID
WHATSAPP_BUSINESS_ACCOUNT_ID=   # Developer App Business ID
WHATSAPP_ACCESS_TOKEN=          # used when the team has no token of its own
WHATSAPP_APP_ID=                # Embedded Signup, public
WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID=
APP_URL=http://localhost:3000   # origin in invite emails; allow it in Supabase redirect URLs
```

**Link the number to your team.** The owner can connect it from **Team** when `WHATSAPP_APP_ID` and `WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID` are set. The API exchanges the code, stores the token in `whatsapp_secrets`, and subscribes the app. Until those two values are set, link the test number in the Supabase SQL editor:

```sql
insert into whatsapp_accounts (team_id, phone_number_id, waba_id)
select id, '<PHONE_NUMBER_ID>', '<WABA_ID>' from teams where name = '<your team name>';
```

**Expose the API and register the webhook**

1. Run the API, then give it a public URL: `npx cloudflared tunnel --url http://localhost:4000` (or `ngrok http 4000`).
2. In the app, open WhatsApp → **Configuration** → Webhook. Set the callback URL to `https://<tunnel>/webhooks/whatsapp`, enter your verify token, and click **Verify and save**.
3. Under Webhook fields, **subscribe to `messages`**.
4. Subscribe your app to the WhatsApp Business Account. Without this, Meta's **Test** button works but real messages never arrive:

   ```bash
   curl -X POST "https://graph.facebook.com/v21.0/<WABA_ID>/subscribed_apps" \
     -H "Authorization: Bearer <WHATSAPP_ACCESS_TOKEN>"
   ```

5. Message the test number from your phone. The API logs `[whatsapp] stored text from +…` and the sender appears in Contacts.

**Troubleshooting**

| Log / symptom | Cause |
|---|---|
| `verification rejected` | Verify token in Meta doesn't match `WHATSAPP_VERIFY_TOKEN` |
| `rejected: bad signature` | Wrong `WHATSAPP_APP_SECRET` |
| `skipped … not linked to a team` | No `whatsapp_accounts` row for that phone number ID (expected for Meta's Test button, which uses a fake ID) |
| Test button works, real messages don't | App not subscribed to the WhatsApp Business Account (step 4) |
| Nothing arrives at all | Tunnel stopped or its URL changed: quick tunnels get a new URL on every restart, so re-save it in Meta |

To check your setup:

```bash
# Apps subscribed to the WhatsApp Business Account (your app should be listed)
curl "https://graph.facebook.com/v21.0/<WABA_ID>/subscribed_apps" -H "Authorization: Bearer <WHATSAPP_ACCESS_TOKEN>"

# Your app's webhook URL and fields
curl "https://graph.facebook.com/v21.0/<APP_ID>/subscriptions" -H "Authorization: Bearer <APP_ID>|<APP_SECRET>"
```

**Access tokens:** the token from the API Setup page expires after about 24 hours. For a permanent one, create a System User in Business settings (Users → System users), assign it your app and WhatsApp account, and generate a token with no expiry and the `whatsapp_business_messaging` and `whatsapp_business_management` permissions. Receiving messages doesn't need a token.

## How It Works

### Auth and teams

1. Sign up or log in at `/login` with email and password (Supabase Auth).
2. A new user with no team lands on `/onboarding`, creates a team and becomes its **owner**.
3. `apps/web/proxy.ts` redirects signed-out users to `/login`.

### Inviting teammates

1. The owner opens **Team** (`/team`) and invites someone by email.
2. The teammate signs up or logs in with that same email.
3. Onboarding shows the invite with a **Join** button. Accepting adds them to the team as a **member**.

Mini CRM emails that address a sign-in link through Supabase Auth. A new person gets an invite email. Someone who already has an account gets a sign-in link. They join from the setup screen after they sign in. If the email cannot be sent, the invite is still saved and the page says so.

The Supabase **Invite user** and **Magic link** templates need to open `/auth/confirm?token_hash={{ .TokenHash }}&type=invite` (use `magiclink` for the magic-link template), the same shape as sign-up confirmation. `APP_URL` is the origin those links return to. Owners can also revoke pending invites and remove members.

### Contacts

- `/contacts` lists the team's contacts, 50 at a time, with the total that matches the current search. Add one by hand with a name and phone number, change its stage straight from the list, and search by name or phone or filter by stage, assignee or tag. Search and filters cover the whole team. Export CSV downloads the list, including a won or lost reason. Import CSV adds people from `name, phone, stage, assignee, tags`, and can include `reason` and `note` when the stage is won or lost. A number already on the team is left as it is.
- `/contacts/[id]` shows one contact: edit name and phone, set the stage and assignee, add or remove tags, and write notes.
- Phone numbers are stored as digits with the country code and no `+` (for example `919876543210`), the format WhatsApp uses. Each number can only appear once per team.

### Incoming WhatsApp messages

```
Customer's WhatsApp → Meta Cloud API → POST /webhooks/whatsapp (apps/api) → ingest_whatsapp_message() → contacts + messages
```

1. Meta sends each event to `POST /webhooks/whatsapp` in `apps/api/app/whatsapp.py`.
2. The API checks the `X-Hub-Signature-256` header against `WHATSAPP_APP_SECRET` and rejects anything unsigned or forged. It replies `200` straight away, because Meta retries slow responses.
3. For each message, it calls the `ingest_whatsapp_message` database function, which in one transaction:
   - finds the team from the payload's `phone_number_id` (`whatsapp_accounts` table),
   - creates the contact, or updates an existing one, using the sender's WhatsApp profile name if the contact has no name yet and updating `last_message_at`,
   - inserts the message. `wa_message_id` is unique, so Meta's retries never create duplicates.
4. Text, button and list replies are stored as text. Images, videos, voice notes, stickers, and documents keep a short label plus any caption, and store the media id so the thread can open the file. Delivery and read receipts update a sent message to Sent, Delivered, Read, or Failed. Opening a file needs the migration that adds `messages.media_id` and `whatsapp_secrets`. Status on the bubble needs `20261214160000_message_delivery_status.sql`. Text replies are only sent within 24 hours of the customer's last message. After that, `POST /messages/send-template` sends one approved template. The owner syncs templates from Team. That needs `20261214180000_whatsapp_templates.sql`.

`GET /webhooks/whatsapp` answers Meta's one-time verification when you save the webhook URL.

### Messages

Clients can only read `messages`. The API writes them using the service-role key, which bypasses RLS: the webhook saves incoming messages, and `POST /messages/send` saves text replies. A file is downloaded when someone opens it. It is not stored in the database.

## Database

Migrations are in `supabase/migrations/`.

| Table | Purpose |
|-------|---------|
| `teams` | One row per business |
| `team_members` | Users in a team, with role `owner` or `member` |
| `invites` | Pending and accepted invites, by email |
| `contacts` | Leads: phone, name, stage, assignee, tags, won/lost reason |
| `contact_events` | Who changed a contact, and how. Not editable |
| `messages` | WhatsApp messages, inbound and outbound |
| `notes` | Notes on a contact |
| `reminders` | Follow-up reminders |
| `templates` | Quick-reply templates |
| `whatsapp_accounts` | Which team a WhatsApp number (`phone_number_id`) belongs to |
| `whatsapp_templates` | Templates synced from the team's WhatsApp account |
| `whatsapp_secrets` | Per-team WhatsApp access token. No policies for signed-in users |

Supabase stores login credentials in its own `auth.users` table, not in these tables.

**Access control:**
- Row-level security is on for every table, so users can only read and write rows that belong to their own team.
- Only owners can invite, revoke invites, remove members or rename the team.
- `messages` and `whatsapp_accounts` are read-only for users. Only the API (service role) writes them.
- Any team member can add notes, but only a note's author can edit or delete it, and only its text can change.
- The membership checks live in a `private` schema that the API doesn't expose.

**Database functions** (signed-in users only):

- `create_team(team_name)`: creates a team and makes the caller its owner
- `my_pending_invites()`: lists invites addressed to the caller's email
- `accept_invite(invite_id)`: joins the team; only the invited email can accept
- `team_members_with_email(t)`: lists a team's members with their emails

**API-only function** (service role):

- `ingest_whatsapp_message(...)`: stores one incoming WhatsApp message, creating or updating the contact; repeats are ignored
