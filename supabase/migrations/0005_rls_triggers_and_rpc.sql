-- 0005_rls_triggers_and_rpc.sql
-- Row Level Security policies, auth user provisioning trigger, and atomic registration RPCs

-- ============================================================================
-- 1. Helper Functions (SECURITY DEFINER with fixed search_path)
-- ============================================================================

create or replace function public.is_institution_organizer(p_institution_id uuid, p_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.memberships m
    join public.roles r on r.id = m.role_id
    where m.user_id = p_user_id
      and m.status = 'active'
      and (
        r.key = 'super_admin'
        or (m.institution_id = p_institution_id and r.key in ('institution_admin', 'event_admin'))
      )
  );
$$;

create or replace function public.can_manage_event(p_event_id uuid, p_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.events e
    where e.id = p_event_id
      and e.deleted_at is null
      and (
        e.created_by = p_user_id
        or public.is_institution_organizer(e.institution_id, p_user_id)
        or exists (
          select 1 from public.event_staff es
          where es.event_id = e.id and es.user_id = p_user_id
        )
      )
  );
$$;

-- ============================================================================
-- 2. Auth User Provisioning Trigger
-- ============================================================================

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role_key text;
  v_full_name text;
  v_phone text;
  v_inst_name text;
  v_inst_slug text;
  v_inst_id uuid;
  v_role_id uuid;
begin
  v_full_name := coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), split_part(new.email, '@', 1));
  v_phone := nullif(trim(new.raw_user_meta_data->>'phone'), '');
  v_role_key := coalesce(new.raw_user_meta_data->>'role', 'participant');

  -- Only allow self-signup as participant or event_admin (organizer)
  if v_role_key not in ('participant', 'event_admin') then
    v_role_key := 'participant';
  end if;

  if v_role_key = 'event_admin' then
    v_inst_name := coalesce(nullif(trim(new.raw_user_meta_data->>'institution_name'), ''), v_full_name || ' Campus');
    v_inst_slug := regexp_replace(lower(v_inst_name), '[^a-z0-9]+', '-', 'g');
    v_inst_slug := trim(both '-' from v_inst_slug);
    if v_inst_slug = '' then
      v_inst_slug := 'campus';
    end if;
    v_inst_slug := v_inst_slug || '-' || substr(replace(new.id::text, '-', ''), 1, 6);

    insert into public.institutions (name, slug, contact_email)
    values (v_inst_name, v_inst_slug, new.email)
    returning id into v_inst_id;

    insert into public.institution_settings (institution_id)
    values (v_inst_id)
    on conflict (institution_id) do nothing;
  end if;

  insert into public.profiles (id, email, full_name, phone, primary_institution_id)
  values (new.id, new.email, v_full_name, v_phone, v_inst_id)
  on conflict (id) do update
    set email = excluded.email,
        full_name = case when public.profiles.full_name = '' then excluded.full_name else public.profiles.full_name end,
        primary_institution_id = coalesce(public.profiles.primary_institution_id, excluded.primary_institution_id);

  select id into v_role_id from public.roles where key = v_role_key limit 1;

  if v_role_id is not null then
    insert into public.memberships (user_id, role_id, institution_id, status, accepted_at)
    values (new.id, v_role_id, v_inst_id, 'active', now())
    on conflict (user_id, role_id, institution_id) do nothing;
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================================
-- 3. Atomic Registration & Review RPCs
-- ============================================================================

create or replace function public.register_for_event(
  p_event_id uuid,
  p_full_name text,
  p_email text,
  p_phone text default null,
  p_team_name text default null,
  p_answers jsonb default '[]'::jsonb,
  p_consent_accepted boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_event record;
  v_active_count integer;
  v_existing_id uuid;
  v_status text;
  v_reg_id uuid;
  v_reg_code text;
  v_qr_nonce text;
  v_team_id uuid;
  v_ans jsonb;
begin
  if v_user_id is null then
    raise exception 'Authentication required to register';
  end if;

  -- Lock event row to enforce capacity safely under concurrency
  select * into v_event
  from public.events
  where id = p_event_id and deleted_at is null
  for update;

  if not found then
    raise exception 'Event not found';
  end if;

  if v_event.status not in ('published', 'registration_open') then
    raise exception 'Registration is not open for this event';
  end if;

  if v_event.registration_open_at is not null and now() < v_event.registration_open_at then
    raise exception 'Registration has not opened yet';
  end if;

  if v_event.registration_close_at is not null and now() > v_event.registration_close_at then
    raise exception 'Registration deadline has passed';
  end if;

  -- Prevent duplicate active registration for same user or email on this event
  select id into v_existing_id
  from public.registrations
  where event_id = p_event_id
    and status <> 'cancelled'
    and (
      participant_id = v_user_id
      or lower(participant_email_snapshot) = lower(trim(p_email))
    )
  limit 1;

  if v_existing_id is not null then
    raise exception 'You are already registered for this event';
  end if;

  -- Check capacity (count pending + approved registrations)
  select count(*) into v_active_count
  from public.registrations
  where event_id = p_event_id
    and status in ('pending', 'approved');

  if v_event.max_capacity is not null and v_active_count >= v_event.max_capacity then
    raise exception 'Event has reached maximum capacity';
  end if;

  -- Optional team creation if team name provided
  if p_team_name is not null and char_length(trim(p_team_name)) >= 2 then
    insert into public.teams (event_id, name, leader_id, invite_code, status)
    values (
      p_event_id,
      trim(p_team_name),
      v_user_id,
      upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
      'submitted'
    )
    returning id into v_team_id;

    insert into public.team_members (team_id, user_id, role, status)
    values (v_team_id, v_user_id, 'leader', 'active');
  end if;

  -- Status: if approval_required is true -> pending, else approved
  v_status := case when v_event.approval_required then 'pending' else 'approved' end;
  v_reg_code := 'CF-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  v_qr_nonce := replace(gen_random_uuid()::text, '-', '');

  insert into public.registrations (
    event_id,
    participant_id,
    participant_email_snapshot,
    participant_name_snapshot,
    team_id,
    registration_code,
    qr_nonce,
    status,
    consent_accepted
  ) values (
    p_event_id,
    v_user_id,
    lower(trim(p_email)),
    trim(p_full_name),
    v_team_id,
    v_reg_code,
    v_qr_nonce,
    v_status,
    coalesce(p_consent_accepted, true)
  )
  returning id into v_reg_id;

  -- Save phone if provided
  if p_phone is not null and trim(p_phone) <> '' then
    insert into public.registration_answers (registration_id, field_key, field_label_snapshot, value_text)
    values (v_reg_id, 'phone', 'Phone Number', trim(p_phone))
    on conflict (registration_id, field_key) do update set value_text = excluded.value_text;
  end if;

  -- Save dynamic answers
  if p_answers is not null and jsonb_typeof(p_answers) = 'array' then
    for v_ans in select * from jsonb_array_elements(p_answers)
    loop
      insert into public.registration_answers (
        registration_id,
        field_id,
        field_key,
        field_label_snapshot,
        value_text,
        value_json
      ) values (
        v_reg_id,
        nullif(v_ans->>'field_id', '')::uuid,
        v_ans->>'field_key',
        coalesce(v_ans->>'field_label', v_ans->>'field_key'),
        v_ans->>'value_text',
        v_ans->'value_json'
      )
      on conflict (registration_id, field_key) do update
        set value_text = excluded.value_text,
            value_json = excluded.value_json;
    end loop;
  end if;

  -- Create in-app notification for participant
  insert into public.notifications (user_id, event_id, type, title, message, action_url)
  values (
    v_user_id,
    p_event_id,
    case when v_status = 'approved' then 'registration_approved' else 'registration_confirmed' end,
    case when v_status = 'approved' then 'Registration Approved' else 'Registration Submitted' end,
    'Your registration (' || v_reg_code || ') for ' || v_event.title || ' is ' || v_status || '.',
    '/my-registrations'
  );

  return jsonb_build_object(
    'id', v_reg_id,
    'registration_code', v_reg_code,
    'status', v_status
  );
end;
$$;

-- ============================================================================
-- 4. Enable RLS & Policies
-- ============================================================================

alter table public.institutions enable row level security;
alter table public.institution_settings enable row level security;
alter table public.departments enable row level security;
alter table public.academic_sessions enable row level security;
alter table public.profiles enable row level security;
alter table public.roles enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.memberships enable row level security;
alter table public.event_categories enable row level security;
alter table public.events enable row level security;
alter table public.event_staff enable row level security;
alter table public.event_sessions enable row level security;
alter table public.event_faqs enable row level security;
alter table public.event_documents enable row level security;
alter table public.registration_forms enable row level security;
alter table public.registration_fields enable row level security;
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.team_invitations enable row level security;
alter table public.registrations enable row level security;
alter table public.registration_answers enable row level security;
alter table public.waitlist_entries enable row level security;
alter table public.attendance_records enable row level security;
alter table public.announcements enable row level security;
alter table public.notifications enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.audit_logs enable row level security;
alter table public.integration_settings enable row level security;

-- Roles & Permissions (read-only for authenticated)
create policy "roles_select_all" on public.roles for select to authenticated, anon using (true);
create policy "permissions_select_all" on public.permissions for select to authenticated using (true);
create policy "role_permissions_select_all" on public.role_permissions for select to authenticated using (true);

-- Profiles
create policy "profiles_select_own" on public.profiles for select to authenticated using (id = auth.uid());
create policy "profiles_update_own" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy "profiles_insert_own" on public.profiles for insert to authenticated with check (id = auth.uid());

-- Institutions
create policy "institutions_select_active" on public.institutions for select to authenticated, anon using (deleted_at is null and is_active = true);
create policy "institutions_insert_auth" on public.institutions for insert to authenticated with check (true);
create policy "institutions_update_org" on public.institutions for update to authenticated using (public.is_institution_organizer(id));

-- Memberships
create policy "memberships_select_own" on public.memberships for select to authenticated using (user_id = auth.uid());

-- Event Categories
create policy "event_categories_select_all" on public.event_categories for select to authenticated, anon using (is_active = true);
create policy "event_categories_manage_org" on public.event_categories for all to authenticated
  using (public.is_institution_organizer(institution_id))
  with check (public.is_institution_organizer(institution_id));

-- Events
create policy "events_select_public" on public.events for select to authenticated, anon
  using (
    deleted_at is null
    and (
      (status in ('published', 'registration_open', 'registration_closed', 'ongoing', 'completed') and visibility = 'public')
      or (auth.uid() is not null and public.can_manage_event(id, auth.uid()))
    )
  );

create policy "events_insert_organizer" on public.events for insert to authenticated
  with check (
    created_by = auth.uid()
    and public.is_institution_organizer(institution_id, auth.uid())
  );

create policy "events_update_organizer" on public.events for update to authenticated
  using (public.can_manage_event(id, auth.uid()))
  with check (public.can_manage_event(id, auth.uid()));

create policy "events_delete_organizer" on public.events for delete to authenticated
  using (public.can_manage_event(id, auth.uid()));

-- Registration Forms & Fields
create policy "reg_forms_select_visible" on public.registration_forms for select to authenticated, anon
  using (
    exists (
      select 1 from public.events e
      where e.id = event_id and e.deleted_at is null
        and (e.status in ('published', 'registration_open', 'registration_closed', 'ongoing', 'completed') or public.can_manage_event(e.id, auth.uid()))
    )
  );

create policy "reg_forms_manage_org" on public.registration_forms for all to authenticated
  using (public.can_manage_event(event_id, auth.uid()))
  with check (public.can_manage_event(event_id, auth.uid()));

create policy "reg_fields_select_visible" on public.registration_fields for select to authenticated, anon
  using (
    exists (
      select 1 from public.registration_forms rf
      join public.events e on e.id = rf.event_id
      where rf.id = form_id and e.deleted_at is null
        and (e.status in ('published', 'registration_open', 'registration_closed', 'ongoing', 'completed') or public.can_manage_event(e.id, auth.uid()))
    )
  );

create policy "reg_fields_manage_org" on public.registration_fields for all to authenticated
  using (
    exists (
      select 1 from public.registration_forms rf
      where rf.id = form_id and public.can_manage_event(rf.event_id, auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.registration_forms rf
      where rf.id = form_id and public.can_manage_event(rf.event_id, auth.uid())
    )
  );

-- Registrations
create policy "registrations_select_own_or_org" on public.registrations for select to authenticated
  using (
    participant_id = auth.uid()
    or public.can_manage_event(event_id, auth.uid())
  );

create policy "registrations_update_own_or_org" on public.registrations for update to authenticated
  using (
    participant_id = auth.uid()
    or public.can_manage_event(event_id, auth.uid())
  )
  with check (
    participant_id = auth.uid()
    or public.can_manage_event(event_id, auth.uid())
  );

-- Registration Answers
create policy "reg_answers_select_own_or_org" on public.registration_answers for select to authenticated
  using (
    exists (
      select 1 from public.registrations r
      where r.id = registration_id
        and (r.participant_id = auth.uid() or public.can_manage_event(r.event_id, auth.uid()))
    )
  );

-- Teams & Team Members
create policy "teams_select_own_or_org" on public.teams for select to authenticated
  using (leader_id = auth.uid() or public.can_manage_event(event_id, auth.uid()));

create policy "team_members_select_own_or_org" on public.team_members for select to authenticated
  using (
    user_id = auth.uid()
    or exists (select 1 from public.teams t where t.id = team_id and public.can_manage_event(t.event_id, auth.uid()))
  );

-- Announcements
create policy "announcements_select_published" on public.announcements for select to authenticated, anon
  using (
    event_id is null
    or exists (
      select 1 from public.events e
      where e.id = event_id and e.deleted_at is null
        and (e.status in ('published', 'registration_open', 'registration_closed', 'ongoing', 'completed') or public.can_manage_event(e.id, auth.uid()))
    )
  );

create policy "announcements_manage_org" on public.announcements for all to authenticated
  using (event_id is not null and public.can_manage_event(event_id, auth.uid()))
  with check (event_id is not null and public.can_manage_event(event_id, auth.uid()));

-- Notifications
create policy "notifications_select_own" on public.notifications for select to authenticated using (user_id = auth.uid());
create policy "notifications_update_own" on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create or replace function public.review_registration(
  p_registration_id uuid,
  p_decision text,
  p_rejection_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_reg record;
  v_event record;
  v_approved_count integer;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_decision not in ('approved', 'rejected') then
    raise exception 'Invalid decision. Must be approved or rejected';
  end if;

  select * into v_reg
  from public.registrations
  where id = p_registration_id
  for update;

  if not found then
    raise exception 'Registration not found';
  end if;

  if not public.can_manage_event(v_reg.event_id, v_user_id) then
    raise exception 'Unauthorized to review registrations for this event';
  end if;

  select * into v_event
  from public.events
  where id = v_reg.event_id and deleted_at is null
  for update;

  if p_decision = 'approved' and v_reg.status <> 'approved' and v_event.max_capacity is not null then
    select count(*) into v_approved_count
    from public.registrations
    where event_id = v_reg.event_id and status = 'approved';

    if v_approved_count >= v_event.max_capacity then
      raise exception 'Event has reached maximum approved capacity';
    end if;
  end if;

  update public.registrations
  set status = p_decision,
      rejection_reason = case when p_decision = 'rejected' then nullif(trim(p_rejection_reason), '') else null end,
      reviewed_by = v_user_id,
      reviewed_at = now(),
      updated_at = now()
  where id = p_registration_id;

  if v_reg.participant_id is not null then
    insert into public.notifications (user_id, event_id, type, title, message, action_url)
    values (
      v_reg.participant_id,
      v_reg.event_id,
      case when p_decision = 'approved' then 'registration_approved' else 'registration_rejected' end,
      case when p_decision = 'approved' then 'Registration Approved' else 'Registration Rejected' end,
      case
        when p_decision = 'approved' then 'Your registration (' || v_reg.registration_code || ') for ' || v_event.title || ' has been approved.'
        else 'Your registration (' || v_reg.registration_code || ') for ' || v_event.title || ' was rejected.' || coalesce(' Reason: ' || nullif(trim(p_rejection_reason), ''), '')
      end,
      '/my-registrations'
    );
  end if;

  return jsonb_build_object(
    'id', p_registration_id,
    'status', p_decision
  );
end;
$$;