# Mini CRM — features so far

As of 13 December 2026. This describes what the product does today. Anything listed at the end is not built yet.

Mini CRM is a shared workspace for a small team (about 2–5 people). People sign in, belong to one team, and work leads that arrive on WhatsApp. The app has a home work list, a contact list, a shared inbox that can send replies, follow-up reminders, quick replies, and three inbox assists: a reply draft, a handoff summary, and a suggested follow-up.

## Sign in

- Sign up and log in with email and password (Supabase Auth). Passwords must be at least 6 characters.
- If email confirmation is turned on in Supabase, signup tells the person to check their email. The confirmation link lands on `/auth/confirm` and then signs them in.
- Log out from the sidebar (or the mobile header).
- Signed-out visitors are sent to `/login`. A signed-in person who opens `/login` is sent home.

## Teams

A person with no team lands on onboarding.

- Create a team by entering a business name. The creator becomes the **owner**.
- If that email has a pending invite, onboarding lists the team and offers **Join**. Accepting adds them as a **member** and sends them home.
- Each person uses their first team membership. The sidebar shows the team name, the signed-in email, and the role (owner or member).

### Inviting teammates

Owners manage this on **Team**.

- Invite someone by email. The address is stored in lowercase. The same email cannot be invited twice to the same team, and an owner cannot invite themselves.
- Invite emails are not sent. The owner tells the person which email to sign up or log in with. They accept the invite during onboarding.
- See pending invites and revoke one.
- See members (email and role) and remove a member. An owner cannot remove themselves from this screen.

Only the owner can invite, revoke an invite, or remove a member. Members can open the team page and see the lists.

## Home

**Home** is a work list for the day, not a blank landing page.

- Counts for follow-ups that are due or overdue, conversations waiting on a reply, new leads with no owner, and **In Talks** contacts quiet for 3 days.
- Each row links to the contact or the conversation.
- A due reminder can be marked done from this page.

"Waiting on a reply" means the latest stored WhatsApp message on that contact is inbound.

## Contacts

**Contacts** lists up to 200 people, newest message first, then newest contact.

Each row shows name (or "Unnamed"), phone with a leading `+`, stage, assignee email, tags, and a link into the inbox.

### Add and edit

- Add a contact with a name and phone number. On success the app opens that contact.
- Phone numbers are stored as digits with the country code and no `+` (for example `919876543210`), the same shape WhatsApp uses. The number must be 8–15 digits. A leading `00` is stripped.
- A phone number can appear only once per team. Adding or changing to a duplicate shows an error.
- On the contact page, edit the name and phone, or delete the contact.

### Stages

Stages are fixed:

| Stored value | Label |
| --- | --- |
| `new` | New |
| `in_talks` | In Talks |
| `won` | Won |
| `lost` | Lost |

New contacts start at **New**. The stage can be changed from the list or from the contact page. The change saves as soon as the selection changes.

### Assignee

- Assign a contact to a team member, or leave it unassigned.
- The assignee must be a member of the team.
- The list shows the assignee's email.

### Tags

- Add a tag on the contact page. Tags are lowercased, spaces become hyphens, and they are cut at 32 characters. Adding the same tag twice does nothing.
- Remove a tag from the contact page.
- On the list, a tag is a link that filters the list to contacts with that tag.

### Search and filter

The list can be narrowed by any combination of:

- Name or phone (search ignores punctuation that would break the query; a search that contains digits also matches the phone)
- Stage
- Assignee, including "Unassigned"
- A single tag

A clear link resets the filters. If nothing matches, the page says so.

### Notes

- Any team member can write a note on a contact.
- Notes are listed newest first on the contact page, with the author's email and the time.
- The same notes appear in the inbox timeline, in time order with the WhatsApp messages, so a teammate can see them while reading the thread.
- The author can delete their own note. There is no edit box in the app. The database does allow an author to change only the note text.

## Inbox

**Inbox** is the shared conversation view.

- The list shows the team's contacts, newest message first. Each row has a short preview of the latest WhatsApp message.
- Search matches the name, phone, or preview. A "Needs reply" filter keeps only conversations whose latest message is inbound.
- Opening a conversation shows WhatsApp messages and internal notes on one timeline. Inbound messages, outbound replies, and notes are visually distinct.
- The page refreshes when a new message or contact change arrives through Supabase Realtime.
- The composer sends a text reply. A quick reply can be inserted first. Ctrl+Enter or Cmd+Enter also sends.

Sending only works when `WHATSAPP_ACCESS_TOKEN` is set and the team has a linked number in `whatsapp_accounts`. The web app calls `POST /messages/send` on the API with the signed-in person's session. The API checks that they belong to the contact's team, sends the text through the Meta Cloud API, stores the outbound message (`direction` outbound, `sent_by` set), and updates `last_message_at`. Team members still cannot write the `messages` table themselves.

## Follow-ups

On a contact, any member can add a reminder with a due time, an assignee, and an optional note. The assignee must be on the team.

Open reminders are listed on the contact. Reminders that are due today or overdue also appear on home. Marking one done sets `done_at`.

## Quick replies

**Quick replies** are saved title-and-body templates.

- The owner can add and delete them.
- Anyone on the team can read them and insert one into the inbox composer.
- The title is limited to 80 characters and the body to 4096, the same cap as a WhatsApp text.

## WhatsApp

The API is a Python FastAPI service. It receives messages and sends text replies. A customer "connect WhatsApp" flow is not built. Linking a number is still a row in `whatsapp_accounts`.

### Receive

- Meta verifies the webhook at `GET /webhooks/whatsapp` using `WHATSAPP_VERIFY_TOKEN`.
- `POST /webhooks/whatsapp` checks the `X-Hub-Signature-256` header against the app secret and rejects unsigned or forged bodies. The API answers `200` before it stores the message, because Meta retries slow responses.
- For each message, the database finds the team from the phone number ID, then creates the contact or updates the existing one. If the contact has no name yet, the sender's WhatsApp profile name is used. `last_message_at` is updated.
- The message is stored as inbound. `wa_message_id` is unique, so a retry from Meta does not create a duplicate.
- Text, button replies, and list replies are stored as text. Images, videos, and documents are stored as a label such as `[image]` plus the caption. Delivery and read receipts are ignored.
- A message for a phone number ID that is not linked to a team is skipped.

### Send

- `POST /messages/send` requires the signed-in user's access token.
- The body is a contact id and the text (1–4096 characters).
- The API uses the team's `phone_number_id` and `WHATSAPP_ACCESS_TOKEN`. It stores Meta's message id on the outbound row.
- If WhatsApp accepts the message and the database insert fails, the API says so and tells the sender not to retry, because a second try would message the customer again.

`GET /` and `GET /health` only confirm that the API process is up.

## Access control

Row-level security is on for every table. A signed-in user only sees rows for a team they belong to.

- Only owners can invite, revoke invites, remove members, or rename the team. Renaming has no screen yet; the rule is in the database.
- Messages and WhatsApp account rows are read-only for users. The API writes them with the service-role key: the webhook for inbound messages, and `POST /messages/send` for outbound ones.
- Any member can add a note. Only the author can delete it, and a note cannot be moved to another contact or team.
- Any member can create and complete reminders for their team. The app checks that the contact and the assignee belong to that team.
- The app only lets the owner add or delete quick replies.
- Creating a team, listing your pending invites, accepting an invite, and listing members with their emails are database functions available to the signed-in user.
- Storing an incoming WhatsApp message is a database function only the API may call.

## AI assists

These run from the inbox for the open contact. Each one reads that contact's messages and notes, and only after the API has checked the caller is on the team. Nothing is sent to the customer, and nothing is saved, until the person uses the result.

- **Draft reply** fills the composer. The person edits it and sends it themselves.
- **Summarize** shows a few sentences: what the customer wants, what was already promised, and what is still open. The summary stays on the screen. It is not stored.
- **Suggest follow-up** proposes one reminder when the thread mentions a time to continue. Accepting it creates a normal reminder assigned to the person who clicked. Dismissing it saves nothing.

They call `POST /ai/draft`, `POST /ai/summary`, and `POST /ai/follow-up`. The model is `OPENAI_MODEL`, or `gpt-4o-mini` when that is unset. Without `OPENAI_API_KEY` the buttons return an error and the rest of the CRM still works.

## Not built yet

- Invite emails
- A pipeline board, a won/lost reason, and a history of stage or assignee changes
- Connecting a customer's own WhatsApp number (Embedded Signup)
- Media download, and sending anything other than text
- Suggested stage changes and suggested tags
- BullMQ jobs and Razorpay
