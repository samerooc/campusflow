-- 0004_notifications_audit_integrations.sql
-- Announcements, in-app notifications, preferences, audit logs, integration settings

-- 1. Announcements
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  event_id uuid references public.events(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete restrict,
  title text not null check (char_length(trim(title)) between 2 and 180),
  body text not null check (char_length(trim(body)) >= 2),
  audience text not null default 'registered' check (audience in ('all_participants', 'registered', 'approved', 'waitlisted', 'staff')),
  delivery_channels text[] not null default array['in_app']::text[],
  email_delivery_status text not null default 'not_configured' check (
    email_delivery_status in ('not_configured', 'queued', 'sent', 'failed', 'skipped')
  ),
  sms_delivery_status text not null default 'not_configured' check (
    sms_delivery_status in ('not_configured', 'queued', 'sent', 'failed', 'skipped')
  ),
  published_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index idx_announcements_event on public.announcements(event_id, published_at desc);

-- 2. Notifications
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  event_id uuid references public.events(id) on delete set null,
  type text not null check (
    type in (
      'registration_confirmed',
      'registration_approved',
      'registration_rejected',
      'waitlist_moved',
      'event_reminder',
      'schedule_updated',
      'venue_changed',
      'event_cancelled',
      'team_invitation',
      'team_accepted',
      'announcement',
      'system'
    )
  ),
  title text not null,
  message text not null,
  action_url text,
  is_read boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index idx_notifications_user_unread on public.notifications(user_id, is_read, created_at desc);

-- 3. Notification Preferences
create table if not exists public.notification_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  in_app_enabled boolean not null default true,
  email_enabled boolean not null default false,
  sms_enabled boolean not null default false,
  event_reminders boolean not null default true,
  schedule_updates boolean not null default true,
  team_updates boolean not null default true,
  announcements boolean not null default true,
  updated_at timestamptz not null default now()
);

-- 4. Audit Logs (immutable append-only trail)
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  actor_email text,
  institution_id uuid references public.institutions(id) on delete set null,
  event_id uuid references public.events(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  ip_address text,
  created_at timestamptz not null default now()
);

create index idx_audit_logs_created on public.audit_logs(created_at desc);
create index idx_audit_logs_institution on public.audit_logs(institution_id, created_at desc);
create index idx_audit_logs_event on public.audit_logs(event_id, created_at desc);

-- 5. Integration Settings (external email/SMS status without exposing secrets to client)
create table if not exists public.integration_settings (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid references public.institutions(id) on delete cascade,
  provider_type text not null check (provider_type in ('email', 'sms', 'webhook')),
  provider_name text not null,
  is_enabled boolean not null default false,
  is_configured boolean not null default false,
  config_public jsonb not null default '{}'::jsonb,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique nulls not distinct (institution_id, provider_type)
);