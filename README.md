# CampusFlow — Universal College Event Management System

CampusFlow is a database-driven, multi-role event management platform built with Next.js (App Router), TypeScript, Tailwind CSS, and Supabase (PostgreSQL, Auth, Storage).

All business entities—institutions, departments, academic sessions, event categories, custom registration forms, schedules, teams, attendance records, and analytics—are stored in PostgreSQL and managed through the UI without hardcoded college or event data.

## Architecture

- **Public & Participant Portal (`/`, `/events`, `/dashboard`, `/my-events`, `/teams`, `/notifications`, `/profile`)**: Event discovery, dynamic registration forms, team management, in-app notifications, and HMAC-SHA256 signed QR entry passes.
- **Organizer / Coordinator Portal (`/organizer`)**: 5-step Event Creation Wizard, Dynamic Form Builder, Multi-session Schedule Builder, TanStack Table Registration Management, QR Camera & Manual Check-in Scanner with offline queue, Announcements, and Recharts Analytics + CSV exports.
- **Super Admin / Institution Admin Portal (`/admin`)**: Multi-institution setup, configurable brand accent color & policies, dynamic Department CRUD, User & Scoped Role assignments, Event Oversight, and immutable Audit Logs.

## Database Setup (Supabase)

1. Create a free-tier project at [supabase.com](https://supabase.com).
2. Run the SQL migrations in `supabase/migrations/` in order (`0001_core_platform.sql` through `0006_rls_policies.sql`) using the Supabase SQL Editor or `supabase db push`.
3. Copy `.env.example` to `.env.local` and fill in:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-only)
   - `QR_SIGNING_SECRET` (generate a random 32+ character secret, e.g. `openssl rand -hex 32`)

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000/setup` to verify database connectivity and claim the initial **Super Admin** role.

## First-Time Configuration Workflow

1. Sign up at `/auth/register` and visit `/setup` to claim the initial Super Admin role (locked permanently once one Super Admin exists).
2. Open `/admin/institutions` to create your institution and configure branding/policies.
3. Open `/admin/departments` to create departments and `/admin/settings` to add event categories.
4. Open `/admin/users` to assign `institution_admin`, `event_admin`, or `event_coordinator` roles.
5. Open `/organizer/events/new` to create an event, build its custom registration form, add schedule sessions, and publish.

## Verification & Testing

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

## Vercel Deployment

1. Push this repository to GitHub.
2. Import the repository in Vercel and configure the environment variables from `.env.example`.
3. Add your Vercel production domain to Supabase **Authentication > URL Configuration** (`Site URL` and `Redirect URLs`).