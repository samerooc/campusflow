-- 0002_events_and_forms.sql
-- Event categories, events, staff assignments, sessions, FAQs, documents, dynamic registration forms & fields

-- 1. Event Categories (configured dynamically per institution)
create table if not exists public.event_categories (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 100),
  slug text not null check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description text,
  color_hex text default '#334155',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institution_id, slug),
  unique (institution_id, name)
);

create index idx_event_categories_institution on public.event_categories(institution_id, is_active);

-- 2. Events
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  department_id uuid references public.departments(id) on delete set null,
  academic_session_id uuid references public.academic_sessions(id) on delete set null,
  category_id uuid references public.event_categories(id) on delete set null,
  created_by uuid not null references public.profiles(id) on delete restrict,
  title text not null check (char_length(trim(title)) between 3 and 200),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  short_summary text,
  description text not null default '',
  cover_image_url text,
  event_type text not null default 'general' check (char_length(trim(event_type)) >= 2),
  tags text[] not null default '{}',
  organizer_name text not null default '',
  contact_email text,
  contact_phone text,

  -- Configuration (Step 2)
  delivery_mode text not null default 'offline' check (delivery_mode in ('online', 'offline', 'hybrid')),
  venue_name text,
  venue_address text,
  meeting_url text,
  meeting_instructions text,
  start_at timestamptz not null,
  end_at timestamptz not null,
  registration_open_at timestamptz,
  registration_close_at timestamptz,
  max_capacity integer check (max_capacity is null or max_capacity > 0),
  waitlist_enabled boolean not null default true,
  participation_mode text not null default 'individual' check (participation_mode in ('individual', 'team', 'both')),
  min_team_size integer not null default 1 check (min_team_size >= 1),
  max_team_size integer not null default 1 check (max_team_size >= min_team_size),
  eligibility_criteria text,
  participation_rules text,
  is_paid boolean not null default false,
  fee_amount numeric(10, 2) not null default 0 check (fee_amount >= 0),
  fee_currency text not null default 'INR',
  visibility text not null default 'public' check (visibility in ('public', 'institution_only', 'unlisted')),
  approval_required boolean not null default false,
  allow_cancellation boolean not null default true,
  cancellation_deadline_at timestamptz,

  -- Lifecycle status (Step 5)
  status text not null default 'draft' check (
    status in ('draft', 'published', 'registration_open', 'registration_closed', 'ongoing', 'completed', 'cancelled', 'archived')
  ),
  published_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_at >= start_at),
  check (registration_close_at is null or registration_open_at is null or registration_close_at >= registration_open_at)
);

create index idx_events_institution_status on public.events(institution_id, status) where deleted_at is null;
create index idx_events_discovery on public.events(status, visibility, start_at) where deleted_at is null;
create index idx_events_slug on public.events(slug) where deleted_at is null;

-- 3. Event Staff (scoped coordinator / registration_manager / check_in_staff per event)
create table if not exists public.event_staff (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role_key text not null check (role_key in ('event_admin', 'event_coordinator', 'registration_manager', 'check_in_staff')),
  assigned_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (event_id, user_id)
);

create index idx_event_staff_user on public.event_staff(user_id);
create index idx_event_staff_event on public.event_staff(event_id, role_key);

-- 4. Event Sessions (Multi-day / multi-venue schedule)
create table if not exists public.event_sessions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 2 and 180),
  description text,
  start_at timestamptz not null,
  end_at timestamptz not null,
  venue_room text,
  speaker_name text,
  speaker_bio text,
  capacity integer check (capacity is null or capacity > 0),
  requires_session_registration boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_at >= start_at)
);

create index idx_event_sessions_event on public.event_sessions(event_id, start_at, sort_order);

-- 5. Event FAQs
create table if not exists public.event_faqs (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  question text not null,
  answer text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

-- 6. Event Documents
create table if not exists public.event_documents (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  title text not null,
  file_url text not null,
  file_type text,
  file_size_bytes bigint,
  uploaded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 7. Registration Forms (1 per event)
create table if not exists public.registration_forms (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null unique references public.events(id) on delete cascade,
  consent_statement text,
  confirmation_message text,
  team_questions jsonb not null default '[]'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 8. Registration Fields (Dynamic form schema stored in DB)
create table if not exists public.registration_fields (
  id uuid primary key default gen_random_uuid(),
  form_id uuid not null references public.registration_forms(id) on delete cascade,
  field_key text not null check (field_key ~ '^[a-z0-9_]+$'),
  label text not null check (char_length(trim(label)) between 1 and 140),
  field_type text not null check (
    field_type in ('text', 'textarea', 'email', 'phone', 'number', 'dropdown', 'checkbox', 'radio', 'date', 'file')
  ),
  placeholder text,
  help_text text,
  is_required boolean not null default false,
  is_team_field boolean not null default false,
  options jsonb not null default '[]'::jsonb,
  validation_rules jsonb not null default '{}'::jsonb,
  conditional_rule jsonb,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (form_id, field_key)
);

create index idx_registration_fields_form on public.registration_fields(form_id, sort_order);