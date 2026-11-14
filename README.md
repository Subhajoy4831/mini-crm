# Mini CRM

A simple, first CRM for micro-businesses (2-5 person teams).

## Status

Early development. Auth, teams, invites and manual contact management work. Nothing WhatsApp-related is built yet.

## MVP Progress

- [x] Auth and team invite
- [x] Fixed lead stages: New, In Talks, Won, Lost
- [x] Notes and tags
- [x] Search and filter
- [ ] WhatsApp Business API integration (two-way, auto-logged)
- [ ] Auto-created contacts
- [ ] Shared team inbox with assignee
- [ ] Follow-up reminders
- [ ] Quick reply templates

The database tables for every item above already exist (see [Database](#database)). What's left is the webhook and the UI.

## Stack

- Frontend: Next.js 16, TypeScript, Tailwind (PWA planned)
- Backend: Node.js, Express, TypeScript (webhook + API service)
- Database/Auth/Realtime: Supabase (PostgreSQL)
- Jobs: BullMQ + Redis (planned)
- WhatsApp: Meta Cloud API (planned)
- Payments: Razorpay (planned)

## Structure

```
apps/
  web/        Next.js frontend
  api/        Node.js backend and WhatsApp webhook service
packages/
  shared/     Shared types and utilities
supabase/
  migrations/ SQL migrations
docs/         Product and technical notes
```

## Getting Started

### Prerequisites

- Node.js 20+
- A Supabase project

### 1. Environment variables

Copy `.env.example` to `.env` in the repo root and fill in the Supabase values. The WhatsApp, Redis and Razorpay values aren't needed yet.

The web app reads its own `apps/web/.env.local`:

```
NEXT_PUBLIC_SUPABASE_URL=<same as SUPABASE_URL>
NEXT_PUBLIC_SUPABASE_ANON_KEY=<same as SUPABASE_ANON_KEY>
```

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

Only the web app is needed for now:

```bash
cd apps/web
npm install
npm run dev
```

Open http://localhost:3000.

The API (`apps/api`) only has a `/health` route so far. You'll need it once the WhatsApp webhook is built:

```bash
cd apps/api
npm install
npm run dev   # http://localhost:4000
```

## How It Works

### Auth and teams

1. Sign up or log in at `/login` with email and password (Supabase Auth).
2. A new user with no team lands on `/onboarding`, creates a team and becomes its **owner**.
3. `apps/web/proxy.ts` redirects signed-out users to `/login`.

### Inviting teammates

1. The owner opens **Team** (`/team`) and invites someone by email.
2. The teammate signs up or logs in with that same email.
3. Onboarding shows the invite with a **Join** button. Accepting adds them to the team as a **member**.

Invite emails aren't sent yet, so tell teammates which email to sign up with. Owners can also revoke pending invites and remove members.

### Contacts

- `/contacts` lists the team's contacts. Add one by hand with a name and phone number, change its stage straight from the list, and search by name or phone or filter by stage, assignee or tag.
- `/contacts/[id]` shows one contact: edit name and phone, set the stage and assignee, add or remove tags, and write notes.
- Phone numbers are stored as digits with the country code and no `+` (for example `919876543210`), the format WhatsApp uses. Each number can only appear once per team.

### Messages

Clients can only read `messages`. The API service writes them using the service-role key: the webhook saves incoming messages, and the API saves outgoing ones after Meta accepts the send.

## Database

Migrations are in `supabase/migrations/`.

| Table | Purpose |
|-------|---------|
| `teams` | One row per business |
| `team_members` | Users in a team, with role `owner` or `member` |
| `invites` | Pending and accepted invites, by email |
| `contacts` | Leads: phone, name, stage, assignee, tags |
| `messages` | WhatsApp messages, inbound and outbound |
| `notes` | Notes on a contact |
| `reminders` | Follow-up reminders |
| `templates` | Quick-reply templates |

Supabase stores login credentials in its own `auth.users` table, not in these tables.

**Access control:**
- Row-level security is on for every table, so users can only read and write rows that belong to their own team.
- Only owners can invite, revoke invites, remove members or rename the team.
- The membership checks live in a `private` schema that the API doesn't expose.

**Database functions** (signed-in users only):

- `create_team(team_name)`: creates a team and makes the caller its owner
- `my_pending_invites()`: lists invites addressed to the caller's email
- `accept_invite(invite_id)`: joins the team; only the invited email can accept
- `team_members_with_email(t)`: lists a team's members with their emails
