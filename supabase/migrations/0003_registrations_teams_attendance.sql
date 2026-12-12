-- 0003_registrations_teams_attendance.sql
-- Teams, team members, invitations, registrations, structured answers, waitlist, attendance

-- 1. Teams
create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 120),
  leader_id uuid not null references public.profiles(id) on delete restrict,
  invite_code text not null unique,
  status text not null default 'forming' check (status in ('forming', 'submitted', 'approved', 'rejected', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, name)
);

create index idx_teams_event on public.teams(event_id, status);
create index idx_teams_invite_code on public.teams(invite_code);

-- 2. Team Members
create table if not exists public.team_members (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('leader', 'member')),
  status text not null default 'active' check (status in ('active', 'removed', 'left')),
  joined_at timestamptz not null default now(),
  unique (team_id, user_id)
);

create index idx_team_members_user on public.team_members(user_id, status);

-- 3. Team Invitations
create table if not exists public.team_invitations (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  invited_by uuid not null references public.profiles(id) on delete cascade,
  invited_user_id uuid references public.profiles(id) on delete cascade,
  invited_email text not null,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected', 'expired', 'revoked')),
  expires_at timestamptz not null default (now() + interval '7 days'),
  responded_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index idx_team_invitations_unique_pending
  on public.team_invitations(team_id, lower(invited_email))
  where status = 'pending';

-- 4. Registrations
create table if not exists public.registrations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  participant_id uuid references public.profiles(id) on delete set null,
  participant_email_snapshot text not null,
  participant_name_snapshot text not null,
  team_id uuid references public.teams(id) on delete set null,
  registration_code text not null unique,
  qr_nonce text not null,
  status text not null default 'pending' check (
    status in ('pending', 'approved', 'rejected', 'waitlisted', 'cancelled')
  ),
  internal_notes text,
  rejection_reason text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  cancelled_at timestamptz,
  cancellation_reason text,
  consent_accepted boolean not null default false,
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Prevent duplicate active registrations per participant per event
create unique index idx_registrations_unique_active_participant
  on public.registrations(event_id, participant_id)
  where participant_id is not null and status <> 'cancelled';

create index idx_registrations_event_status on public.registrations(event_id, status, submitted_at);
create index idx_registrations_participant on public.registrations(participant_id, status);
create index idx_registrations_code on public.registrations(registration_code);

-- 5. Registration Answers (structured & validated per field)
create table if not exists public.registration_answers (
  id uuid primary key default gen_random_uuid(),
  registration_id uuid not null references public.registrations(id) on delete cascade,
  field_id uuid references public.registration_fields(id) on delete set null,
  field_key text not null,
  field_label_snapshot text not null,
  value_text text,
  value_json jsonb,
  file_path text,
  created_at timestamptz not null default now(),
  unique (registration_id, field_key)
);

create index idx_registration_answers_reg on public.registration_answers(registration_id);

-- 6. Waitlist Entries
create table if not exists public.waitlist_entries (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  registration_id uuid not null unique references public.registrations(id) on delete cascade,
  position integer not null check (position >= 1),
  status text not null default 'waiting' check (status in ('waiting', 'promoted', 'expired', 'cancelled')),
  promoted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (event_id, position)
);

create index idx_waitlist_event_status on public.waitlist_entries(event_id, status, position);

-- 7. Attendance Records (Event-level and optional Session-level)
create table if not exists public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  session_id uuid references public.event_sessions(id) on delete cascade,
  registration_id uuid not null references public.registrations(id) on delete cascade,
  checked_in_by uuid not null references public.profiles(id) on delete restrict,
  check_in_method text not null default 'qr' check (check_in_method in ('qr', 'manual', 'offline_sync')),
  status text not null default 'checked_in' check (status in ('checked_in', 'checked_out', 'revoked')),
  notes text,
  checked_in_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create unique index idx_attendance_unique_event_checkin
  on public.attendance_records(registration_id)
  where session_id is null and status = 'checked_in';

create unique index idx_attendance_unique_session_checkin
  on public.attendance_records(registration_id, session_id)
  where session_id is not null and status = 'checked_in';

create index idx_attendance_event on public.attendance_records(event_id, checked_in_at);