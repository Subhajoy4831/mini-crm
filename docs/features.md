# Mini CRM — features so far

As of 14 December 2026. This describes what the product does today. Anything listed at the end is not built yet.

Mini CRM is a shared workspace for a small team (about 2–5 people). People sign in, belong to one team, and work leads that arrive on WhatsApp. The app has a home work list, a contact list, a shared inbox that can send replies, follow-up reminders, quick replies, and a Knowledge page of the team's documents. On an open chat the assists are a reply draft, a handoff summary, a suggested follow-up, a reading of a customer file, a suggested stage and tag, and a matching quick reply. Home also walks today's work one person at a time.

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
- Mini CRM then emails that address a sign-in link, using the Supabase Auth mailer. A new person gets an invite email. Someone who already has an account gets a sign-in link. They accept the invite during onboarding. If the email cannot be sent, the invite is still saved and the owner is told to pass the address on themselves.
- The Supabase "Invite user" and "Magic link" email templates need to land on `/auth/confirm` with `token_hash` and `type`, the same way sign-up confirmation already does. Set `APP_URL` to the web app origin and allow it in Supabase redirect URLs.
- See pending invites and revoke one.
- See members (email and role) and remove a member. An owner cannot remove themselves from this screen.

Only the owner can invite, revoke an invite, or remove a member. Members can open the team page and see the lists.

The owner can save a short business type, up to 80 characters, such as real estate or weekend coaching. It is used when a customer file suggests contact details. It does not change the stages. The field appears after `20261214220000_knowledge.sql` is applied.

## Home

**Home** is a work list for the day, not a blank landing page.

- Counts for follow-ups that are due or overdue, conversations waiting on a reply, new leads with no owner, and **In Talks** contacts quiet for 3 days.
- Each row links to the contact or the conversation.
- A due reminder can be marked done from this page.

"Waiting on a reply" means the latest stored WhatsApp message on that contact is inbound.

## Contacts

**Contacts** lists the whole team, 50 people at a time, newest message first, then newest contact. The heading shows the total that matches the current search and filters, for example "312 contacts". **Load more** shows the next 50. Search and filters run on every contact, not only the rows already on screen.

Each row shows name (or "Unnamed"), phone with a leading `+`, stage, assignee email, tags, and a link into the inbox.

### Add and edit

- Add a contact with a name and phone number. On success the app opens that contact.
- Phone numbers are stored as digits with the country code and no `+` (for example `919876543210`), the same shape WhatsApp uses. The number must be 8–15 digits. A leading `00` is stripped.
- A phone number can appear only once per team. Adding or changing to a duplicate shows an error.
- On the contact page, edit the name and phone, or delete the contact.
- **Import from photo or file** sits next to Import CSV. It accepts up to 20 photos of a register or of visiting cards, or one PDF, spreadsheet, or WhatsApp chat export (`.txt` or `.zip`). A review table is shown first. Unsure values are amber. A row with no usable phone is red and is skipped until the phone is fixed. A 10-digit number is stored with 91, and the row says +91 was assumed. A number already on the team, or repeated in the import, is marked "Already in contacts" and is not changed. Importing adds only the new contacts, tags them `import-register`, `import-cards`, `import-sheet`, or `import-whatsapp`, and records the import in history. A chat export becomes one contact, with the chat and a short summary saved as notes. Nobody is messaged. An unfinished import is discarded from the review screen, or removed after 7 days.

### Stages

Stages are fixed:

| Stored value | Label |
| --- | --- |
| `new` | New |
| `in_talks` | In Talks |
| `won` | Won |
| `lost` | Lost |

New contacts start at **New**. The stage can be changed from the list or from the contact page. The change saves as soon as the selection changes. Moving to **Won** or **Lost** asks why first:

- Won: Price fit, Timing, Referral / trust, or Other
- Lost: Price, Timing, Chose someone else, No response, Not a fit, or Other

An optional short note can be added. **Skip** saves the stage and the history says "No reason given". Closing the popup leaves the stage as it was. The same question appears when a suggested stage of Won or Lost is accepted.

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

- Name or phone (search ignores punctuation that would break the query; a search that contains digits also matches the phone). It also matches the text of a note, and the label or value of a detail saved from a document.
- Stage
- Assignee, including "Unassigned"
- A single tag

A clear link resets the filters. If nothing matches, the page says so.

### Spreadsheet

- **Export CSV** downloads the team's contacts: name, phone (digits with the country code), stage, assignee email, tags separated by semicolons, the won/lost reason, and the optional note. A won or lost contact with no reason exports as "No reason given". The file is UTF-8. A cell that starts with `=`, `+`, `-`, or `@` is prefixed so a spreadsheet does not treat it as a formula.
- **Import CSV** reads those same columns. `name` can be blank. `phone` is required and uses the same country-code check as adding one contact. `stage` accepts `new`, `in_talks`, `won`, `lost`, or the labels New, In Talks, Won, and Lost. `assignee` must be a teammate's email. Tags are split on `;` or `|`. `reason` and `note` are optional, and a reason is kept only when the stage is Won or Lost.
- A number already on the team, or repeated in the file, is not changed. Up to 500 contacts per file, and the file must be 1 MB or smaller. Anyone on the team can import or export. Import does not message anyone.

### Details

Details accepted from a customer file are listed on the contact: the label, the value, the file name, the page, and the quoted words. The page says when none have been saved. This needs `20261214240000_contact_details.sql`.

### Notes

- Any team member can write a note on a contact.
- Notes are listed newest first on the contact page, with the author's email and the time.
- The same notes appear in the inbox timeline, in time order with the WhatsApp messages, so a teammate can see them while reading the thread.
- The author can delete their own note. There is no edit box in the app. The database does allow an author to change only the note text.

### History

Every contact change is kept: the contact was added by hand, imported, or created from WhatsApp, the stage changed, the owner changed, a tag was added or removed, or a detail was saved from a file. Each line says who did it and how: by hand, by accepting an AI suggestion, from a document, from a photo of a register, from visiting cards, from a WhatsApp chat, from a spreadsheet, or automatically from WhatsApp. Example: "riya@example.com moved this to In Talks · suggested by AI · Dec 14, 2:14 PM". A saved detail reads like "saved Budget from document: quote.pdf".

The lines are on the contact page, and in the chat in time order with messages and notes. **Show changes** in the chat can hide them. Nobody can edit or delete a history line. This needs `20261214200000_contact_history.sql`. A pipeline board is not built; it would use these stage lines for time in each stage.

## Inbox

**Inbox** is the shared conversation view.

- The list shows the team's contacts, newest message first, 50 at a time. **Load more** shows the next 50. The heading counts every conversation that matches the current search or **Needs reply** filter, including ones not yet on screen. Each row has a short preview of the latest WhatsApp message.
- Search matches the name, phone, or preview across the whole team. **Needs reply** keeps only conversations whose latest message is inbound.
- Opening a conversation shows WhatsApp messages, internal notes, and contact changes on one timeline. Inbound messages, outbound replies, and notes are visually distinct. Changes are small grey lines and can be hidden.
- Photos, videos, voice notes, and files a customer sends can be opened in the thread. The browser asks the API, and the API downloads the file from Meta for that request. The bytes are not stored. Replies are still text. Messages saved before the media columns existed stay as a text label.
- The page refreshes when a new message or contact change arrives through Supabase Realtime.
- The chat header shows **Reply window open · 3h left** or **Reply window closed**. The window is the 24 hours after the customer's last message.
- While the window is open, the composer sends a text reply. A quick reply can be inserted first. Ctrl+Enter or Cmd+Enter also sends. A **Template** option can send an approved template as well.
- When the window is closed, typing is turned off. The chat says it has been more than 24 hours since they last wrote, and asks for an approved template. The picker shows the template name, language, a live preview, and a box for each blank. If the template starts with a greeting, the customer's name is filled in and can be edited. One contact at a time. Nothing is scheduled or sent in bulk.
- A sent template appears as readable text, marked as a template.
- From home, a due follow-up or Start here's reply step opens that picker when the window is closed.

Sending works when the team has a linked number in `whatsapp_accounts` and an access token. A number connected from the Team page stores its token in `whatsapp_secrets`, which signed-in users cannot read. Otherwise the API uses `WHATSAPP_ACCESS_TOKEN`. The web app calls `POST /messages/send` on the API with the signed-in person's session. The API checks that they belong to the contact's team, sends the text through the Meta Cloud API, stores the outbound message (`direction` outbound, `sent_by` set), and updates `last_message_at`. Team members still cannot write the `messages` table themselves. Opening a file calls `GET /messages/{id}/media`, which checks the same membership and streams the file.

## Follow-ups

On a contact, any member can add a reminder with a due time, an assignee, and an optional note. The assignee must be on the team.

Open reminders are listed on the contact. Reminders that are due today or overdue also appear on home. Marking one done sets `done_at`.

## Quick replies

**Quick replies** are saved title-and-body templates.

- The owner can add and delete them.
- Anyone on the team can read them and insert one into the inbox composer.
- The title is limited to 80 characters and the body to 4096, the same cap as a WhatsApp text.

## WhatsApp

The API is a Python FastAPI service. It receives messages, sends text replies, and opens inbound files. The owner can connect a number from **Team** when `WHATSAPP_APP_ID` and `WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID` are set. That flow exchanges Meta's code on the server, stores the token in `whatsapp_secrets`, and subscribes the app to the WhatsApp Business Account. Linking with a SQL insert into `whatsapp_accounts` still works, and those teams keep using `WHATSAPP_ACCESS_TOKEN`.

### Receive

- Meta verifies the webhook at `GET /webhooks/whatsapp` using `WHATSAPP_VERIFY_TOKEN`.
- `POST /webhooks/whatsapp` checks the `X-Hub-Signature-256` header against the app secret and rejects unsigned or forged bodies. The API answers `200` before it stores the message, because Meta retries slow responses.
- For each message, the database finds the team from the phone number ID, then creates the contact or updates the existing one. If the contact has no name yet, the sender's WhatsApp profile name is used. `last_message_at` is updated.
- The message is stored as inbound. `wa_message_id` is unique, so a retry from Meta does not create a duplicate.
- Text, button replies, and list replies are stored as text. Images, videos, voice notes, stickers, and documents keep a short label plus any caption, and also store the media id, kind, mime type, and filename.
- Delivery and read receipts update the outbound row. Status only moves forward: sent, then delivered, then read. A failure replaces any of those and stays, with a short reason such as "Customer's reply window has closed" or "Number not on WhatsApp". A later "delivered" does not replace "read" or "failed". This needs `20261214160000_message_delivery_status.sql`.
- A message for a phone number ID that is not linked to a team is skipped.

### Send

- `POST /messages/send` requires the signed-in user's access token.
- The body is a contact id and the text (1–4096 characters).
- The API uses the team's `phone_number_id` and that team's token (or `WHATSAPP_ACCESS_TOKEN` when the team has none). It stores Meta's message id on the outbound row.
- If WhatsApp accepts the message and the database insert fails, the API says so and tells the sender not to retry, because a second try would message the customer again.
- If WhatsApp rejects the message, the row is still saved with status failed and the reason, and the composer shows that reason. The open chat refreshes when the status changes. The bubble uses small circle, dot, and eye icons, not tick marks.
- Text is refused once the reply window is closed, including from the API. `POST /messages/send-template` sends one approved template. The stored row is the filled-in text, marked as a template. This needs `20261214180000_whatsapp_templates.sql`.

### Templates

- The owner presses **Sync templates** on Team. The page shows when they were last synced.
- The list includes pending and rejected templates. Only approved ones can be sent. A template that needs a file header is listed and cannot be sent from here.
- Templates are created and edited in WhatsApp Manager. The Team page links there.

`GET /` and `GET /health` only confirm that the API process is up.

## Access control

Row-level security is on for every table. A signed-in user only sees rows for a team they belong to.

- Only owners can invite, revoke invites, remove members, or rename the team. Renaming has no screen yet; the rule is in the database.
- Messages and WhatsApp account rows are read-only for users. The API writes them with the service-role key: the webhook for inbound messages, `POST /messages/send` for outbound ones, and `POST /whatsapp/connect` for a number the owner links. `whatsapp_secrets` has no policies for signed-in users.
- Any member can add a note. Only the author can delete it, and a note cannot be moved to another contact or team.
- Any member can create and complete reminders for their team. The app checks that the contact and the assignee belong to that team.
- The app only lets the owner add or delete quick replies, upload or delete knowledge documents, and add a suggested question as a quick reply.
- Contact details are written by the database function that also writes the history line. Members can read them.
- Creating a team, listing your pending invites, accepting an invite, and listing members with their emails are database functions available to the signed-in user.
- Storing an incoming WhatsApp message is a database function only the API may call.

## Knowledge

**Knowledge** is a page of documents the team can quote. The owner adds and removes them. Everyone on the team can open the page and ask a question.

- A file can be a PDF, a Word file (.docx), a photo, or plain text, up to 10 MB. A team can keep 50 current documents.
- Each row shows the name, who uploaded it, the date, the number of pages, and a status: Reading…, Ready, or Couldn't read. An optional **valid until** date can be set.
- Replacing a document keeps the earlier file under Earlier versions. Answers and drafts use the newest version.
- Quick replies are included when someone asks or drafts. They are not copied into the document list.
- **Ask the knowledge base** answers from those documents. The answer shows the file name and page. Opening it marks the words it used. If the documents do not cover the question, the answer is a visible blank such as `[EMI options: not in your documents]`.
- **Draft reply** uses the same documents. A fact it used sits under the draft as a chip, for example `Fees 2026.pdf · p.1`. A fact from a document past its valid-until date is still used, and the chip says it is from an expired document.
- After a document is read, the owner can add up to 10 questions and answers as quick replies. Each one can be edited, added, or skipped. Nothing is saved as a quick reply until they add it.
- Questions a draft could not answer are counted for the last 7 days, on Knowledge and on the owner's home.
- An expired document is named on Knowledge and on the owner's home, with a link to upload a replacement.
- Uploaded files are sent to OpenAI to be read. They are kept until the team deletes them. The same account is on `/privacy`.

This needs `20261214220000_knowledge.sql`.

## AI assists

These run from the inbox for the open contact. Each one reads that contact's messages and notes, and only after the API has checked the caller is on the team. Nothing is sent to the customer, and nothing is saved, until the person uses the result.

- **Draft reply** fills the composer. When the team's documents cover a fact, a chip under the draft names the file and page. A missing fact stays as a visible blank. The person edits the draft and sends it themselves.
- **Summarize** shows a few sentences: what the customer wants, what was already promised, and what is still open. It stays on the screen until they save it as a note.
- **Suggest follow-up** proposes one reminder when the thread mentions a time to continue. Accepting it creates a normal reminder assigned to the person who clicked. Dismissing it saves nothing.
- **Read** sits on a photo, sticker, voice note, or file. It summarizes the file and can suggest contact details, one tag, one stage, and one follow-up. Each is saved only when it is accepted. The summary and the accepted details are also saved as a note, so contact search can find them. The person can change the classification between an ID, a medical document, and a business document. Business fields follow the label the owner saved on Team. An ID document says it looks like an ID and only offers "ID received" with the date. No number from it is shown or saved. A medical document is marked "Not medical advice", suggests no fields, and is left out of Draft reply. A video is played in the thread and is not read. Files over 8 MB are left for download. Accepted details show on the contact under **Details**, and the history line says they came from the file. This needs `20261214240000_contact_details.sql`.
- **Suggest stage** proposes one stage change and one tag. Apply stage and Add tag write the usual contact fields. Won or Lost still asks why. Dismissing saves nothing. The history line says it was suggested by AI.
- **Match a quick reply** offers one saved template when it fits the latest message. Insert puts that saved text in the composer.
- **Start here** on home walks today's due follow-ups, waiting chats, unassigned leads, and quiet In Talks contacts one person at a time. It says who, why, and the next click. The same note sits on that chat until you reply, save the reminder, take the lead, or skip. Nothing is sent until you send it. The reminder and the owner are saved only when you accept them.

They call `POST /ai/draft`, `POST /ai/summary`, `POST /ai/follow-up`, `POST /ai/read-file`, `POST /ai/stage`, `POST /ai/quick-reply`, and `POST /ai/brief`. The model is `OPENAI_MODEL`, or `gpt-4o-mini` when that is unset. Voice notes use `whisper-1`. Without `OPENAI_API_KEY` the buttons return an error and the rest of the CRM still works.

## Not built yet

- A pipeline board. Stage changes are already recorded, which is what a board needs for time in each stage
- Sending photos, videos, or files
- BullMQ jobs and Razorpay
