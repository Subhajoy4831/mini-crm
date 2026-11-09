# WhatsApp CRM

A simple, WhatsApp-first CRM for micro-businesses (2-5 person teams).

## Status

Empty scaffold. No features implemented yet.

## Planned MVP

- WhatsApp Business API integration (two-way, auto-logged)
- Auto-created contacts
- Shared team inbox with assignee
- Fixed lead stages: New, In Talks, Won, Lost
- Notes and tags
- Follow-up reminders
- Quick reply templates
- Auth and team invite
- Search and filter

## Planned Stack

- Frontend: Next.js, TypeScript, Tailwind (PWA)
- Backend: Node.js, TypeScript (webhook + API service)
- Database/Auth/Realtime: Supabase (PostgreSQL)
- Jobs: BullMQ + Redis
- WhatsApp: Meta Cloud API
- Payments: Razorpay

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

1. Copy `.env.example` to `.env` and fill in values.
2. Setup instructions will be added as each app is built.

## License

MIT
