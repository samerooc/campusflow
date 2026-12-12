-- 0001_core_platform.sql
-- Core platform entities: institutions, settings, departments, academic sessions, profiles, RBAC

create extension if not exists "pgcrypto";
create extension if not exists "uuid-ossp";

-- 1. Institutions
create table if not exists public.institutions (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 160),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  short_name text,
  logo_url text,
  address text,
  city text,
  state text,
  country text,
  postal_code text,
  contact_email text,
  contact_phone text,
  website_url text,
  social_links jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_institutions_slug on public.institutions(slug) where deleted_at is null;

-- 2. Institution Settings
create table if not exists public.institution_settings (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null unique references public.institutions(id) on delete cascade,
  brand_accent_color text not null default '#1d4ed8' check (brand_accent_color ~ '^#[0-9a-fA-F]{6}$'),
  timezone text not null default 'UTC',
  date_format text not null default 'MMM d, yyyy',
  time_format text not null default 'HH:mm',
  allow_public_registration boolean not null default true,
  require_email_verification boolean not null default true,
  default_approval_required boolean not null default false,
  allow_external_participants boolean not null default true,
  custom_registration_policy text,
  max_upload_size_mb integer not null default 10 check (max_upload_size_mb between 1 and 50),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Departments
create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 140),
  code text not null check (char_length(trim(code)) between 1 and 24),
  description text,
  head_name text,
  contact_email text,
  status text not null default 'active' check (status in ('active', 'inactive', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institution_id, code),
  unique (institution_id, name)
);

create index idx_departments_institution on public.departments(institution_id, status);

-- 4. Academic Sessions
create table if not exists public.academic_sessions (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 80),
  start_date date not null,
  end_date date not null,
  is_current boolean not null default false,
  status text not null default 'active' check (status in ('active', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date),
  unique (institution_id, name)
);

create index idx_academic_sessions_institution on public.academic_sessions(institution_id, is_current);

-- 5. Profiles (1-to-1 with auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null default '' check (char_length(full_name) <= 160),
  phone text,
  avatar_url text,
  student_or_employee_id text,
  primary_institution_id uuid references public.institutions(id) on delete set null,
  primary_department_id uuid references public.departments(id) on delete set null,
  bio text,
  is_active boolean not null default true,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_profiles_email on public.profiles(email);
create index idx_profiles_institution on public.profiles(primary_institution_id);

-- 6. Roles & Permissions
create table if not exists public.roles (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z_]+$'),
  name text not null,
  description text,
  scope_level text not null check (scope_level in ('platform', 'institution', 'event')),
  is_system boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.permissions (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  name text not null,
  module text not null,
  description text,
  created_at timestamptz not null default now()
);

create table if not exists public.role_permissions (
  role_id uuid not null references public.roles(id) on delete cascade,
  permission_id uuid not null references public.permissions(id) on delete cascade,
  primary key (role_id, permission_id)
);

-- 7. Memberships (user <-> role <-> institution scope)
create table if not exists public.memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  role_id uuid not null references public.roles(id) on delete cascade,
  institution_id uuid references public.institutions(id) on delete cascade,
  department_id uuid references public.departments(id) on delete set null,
  status text not null default 'active' check (status in ('invited', 'active', 'suspended', 'revoked')),
  invited_by uuid references public.profiles(id) on delete set null,
  invited_at timestamptz,
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique nulls not distinct (user_id, role_id, institution_id)
);

create index idx_memberships_user on public.memberships(user_id, status);
create index idx_memberships_institution on public.memberships(institution_id, status);

-- Seed system role definitions (authorization primitives, NOT business data)
insert into public.roles (key, name, description, scope_level, is_system) values
  ('super_admin', 'Super Admin', 'Full platform-wide administration across all institutions', 'platform', true),
  ('institution_admin', 'Institution Admin', 'Full administration within assigned institution', 'institution', true),
  ('event_admin', 'Event Admin', 'Create and administer events within assigned institution', 'institution', true),
  ('event_coordinator', 'Event Coordinator', 'Manage assigned events, schedules, and announcements', 'event', true),
  ('registration_manager', 'Registration Manager', 'Review, approve, reject, and export registrations for assigned events', 'event', true),
  ('check_in_staff', 'Check-in Staff', 'Scan QR codes and record attendance for assigned events', 'event', true),
  ('participant', 'Participant', 'Discover events, register, manage teams, and access QR passes', 'platform', true)
on conflict (key) do nothing;

insert into public.permissions (key, name, module, description) values
  ('platform.manage', 'Manage Platform', 'platform', 'Manage institutions, platform settings, and system health'),
  ('institution.manage', 'Manage Institution', 'institution', 'Edit institution profile, settings, and policies'),
  ('department.manage', 'Manage Departments', 'institution', 'Create, edit, activate, and archive departments'),
  ('user.manage', 'Manage Users & Roles', 'users', 'Invite staff, assign roles, and suspend users'),
  ('event.create', 'Create Events', 'events', 'Create new events'),
  ('event.manage', 'Manage Events', 'events', 'Edit event details, forms, schedules, and status'),
  ('event.publish', 'Publish Events', 'events', 'Transition event publishing lifecycle'),
  ('registration.view', 'View Registrations', 'registrations', 'View event registrations and form answers'),
  ('registration.manage', 'Manage Registrations', 'registrations', 'Approve, reject, add notes, and export registrations'),
  ('checkin.perform', 'Perform Check-in', 'checkin', 'Scan QR codes and record attendance'),
  ('announcement.manage', 'Manage Announcements', 'notifications', 'Publish announcements to event participants'),
  ('analytics.view', 'View Analytics', 'analytics', 'View event and institution analytics and export reports'),
  ('audit.view', 'View Audit Logs', 'security', 'Inspect audit logs and security events')
on conflict (key) do nothing;

-- Map default permissions to roles
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on (
  (r.key = 'super_admin')
  or (r.key = 'institution_admin' and p.key <> 'platform.manage')
  or (r.key = 'event_admin' and p.key in ('event.create','event.manage','event.publish','registration.view','registration.manage','checkin.perform','announcement.manage','analytics.view'))
  or (r.key = 'event_coordinator' and p.key in ('event.manage','registration.view','registration.manage','checkin.perform','announcement.manage','analytics.view'))
  or (r.key = 'registration_manager' and p.key in ('registration.view','registration.manage','analytics.view'))
  or (r.key = 'check_in_staff' and p.key in ('checkin.perform'))
)
on conflict do nothing;