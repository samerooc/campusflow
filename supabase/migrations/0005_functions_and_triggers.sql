-- 0005_functions_and_triggers.sql
-- Triggers, atomic transactional RPCs, concurrency-safe registration, and workflow state machine

-- 1. Generic updated_at trigger
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger trg_institutions_updated before update on public.institutions for each row execute function public.set_updated_at();
create trigger trg_institution_settings_updated before update on public.institution_settings for each row execute function public.set_updated_at();
create trigger trg_departments_updated before update on public.departments for each row execute function public.set_updated_at();
create trigger trg_academic_sessions_updated before update on public.academic_sessions for each row execute function public.set_updated_at();
create trigger trg_profiles_updated before update on public.profiles for each row execute function public.set_updated_at();
create trigger trg_memberships_updated before update on public.memberships for each row execute function public.set_updated_at();
create trigger trg_event_categories_updated before update on public.event_categories for each row execute function public.set_updated_at();
create trigger trg_events_updated before update on public.events for each row execute function public.set_updated_at();
create trigger trg_event_sessions_updated before update on public.event_sessions for each row execute function public.set_updated_at();
create trigger trg_registration_forms_updated before update on public.registration_forms for each row execute function public.set_updated_at();
create trigger trg_registration_fields_updated before update on public.registration_fields for each row execute function public.set_updated_at();
create trigger trg_teams_updated before update on public.teams for each row execute function public.set_updated_at();
create trigger trg_registrations_updated before update on public.registrations for each row execute function public.set_updated_at();
create trigger trg_notification_prefs_updated before update on public.notification_preferences for each row execute function public.set_updated_at();
create trigger trg_integration_settings_updated before update on public.integration_settings for each row execute function public.set_updated_at();

-- 2. Auto-create profile + default participant membership on user signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_participant_role_id uuid;
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(coalesce(new.email, ''), '@', 1))
  )
  on conflict (id) do update
    set email = excluded.email;

  insert into public.notification_preferences (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  select id into v_participant_role_id from public.roles where key = 'participant' limit 1;
  if v_participant_role_id is not null then
    insert into public.memberships (user_id, role_id, institution_id, status, accepted_at)
    values (new.id, v_participant_role_id, null, 'active', now())
    on conflict do nothing;
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 3. Bootstrap first Super Admin (only allowed when zero super_admin memberships exist)
create or replace function public.bootstrap_first_super_admin()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_role_id uuid;
  v_existing_count integer;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select id into v_role_id from public.roles where key = 'super_admin' limit 1;
  if v_role_id is null then
    raise exception 'super_admin role missing';
  end if;

  -- Lock roles row to prevent concurrent bootstrap race
  perform 1 from public.roles where id = v_role_id for update;

  select count(*) into v_existing_count
  from public.memberships
  where role_id = v_role_id and status = 'active';

  if v_existing_count > 0 then
    raise exception 'A Super Admin already exists for this platform';
  end if;

  insert into public.memberships (user_id, role_id, institution_id, status, accepted_at)
  values (v_user_id, v_role_id, null, 'active', now())
  on conflict do nothing;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (v_user_id, 'platform.bootstrap_super_admin', 'membership', v_user_id::text, '{}'::jsonb);

  return true;
end;
$$;

-- 4. Atomic Event Registration RPC (Concurrency-safe with row lock on events)
create or replace function public.register_for_event(
  p_event_id uuid,
  p_participant_id uuid,
  p_team_id uuid default null,
  p_consent_accepted boolean default false,
  p_answers jsonb default '[]'::jsonb,
  p_qr_nonce text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event public.events%rowtype;
  v_profile public.profiles%rowtype;
  v_existing_id uuid;
  v_active_count integer;
  v_status text;
  v_reg_id uuid;
  v_reg_code text;
  v_nonce text;
  v_waitlist_pos integer;
  v_answer jsonb;
  v_team public.teams%rowtype;
  v_team_member_count integer;
begin
  if auth.uid() is null or auth.uid() <> p_participant_id then
    raise exception 'Unauthorized registration attempt';
  end if;

  -- Lock event row to serialize concurrent capacity checks
  select * into v_event
  from public.events
  where id = p_event_id and deleted_at is null
  for update;

  if not found then
    raise exception 'Event not found';
  end if;

  if v_event.status not in ('published', 'registration_open') then
    raise exception 'Registration is not open for this event (status: %)', v_event.status;
  end if;

  if v_event.registration_open_at is not null and now() < v_event.registration_open_at then
    raise exception 'Registration has not opened yet';
  end if;

  if v_event.registration_close_at is not null and now() > v_event.registration_close_at then
    raise exception 'Registration deadline has passed';
  end if;

  select * into v_profile from public.profiles where id = p_participant_id and is_active = true;
  if not found then
    raise exception 'Participant profile not found or inactive';
  end if;

  -- Check duplicate active registration
  select id into v_existing_id
  from public.registrations
  where event_id = p_event_id
    and participant_id = p_participant_id
    and status <> 'cancelled'
  limit 1;

  if v_existing_id is not null then
    raise exception 'You are already registered for this event';
  end if;

  -- Team validation if team_id provided
  if p_team_id is not null then
    select * into v_team from public.teams where id = p_team_id and event_id = p_event_id;
    if not found then
      raise exception 'Team does not belong to this event';
    end if;
    select count(*) into v_team_member_count
    from public.team_members
    where team_id = p_team_id and status = 'active';
    if v_team_member_count < v_event.min_team_size or v_team_member_count > v_event.max_team_size then
      raise exception 'Team size (%) must be between % and %', v_team_member_count, v_event.min_team_size, v_event.max_team_size;
    end if;
  elsif v_event.participation_mode = 'team' then
    raise exception 'This event requires team participation';
  end if;

  -- Count confirmed + pending seats (seats currently held)
  select count(*) into v_active_count
  from public.registrations
  where event_id = p_event_id
    and status in ('approved', 'pending');

  if v_event.max_capacity is not null and v_active_count >= v_event.max_capacity then
    if v_event.waitlist_enabled then
      v_status := 'waitlisted';
    else
      raise exception 'Event capacity is full';
    end if;
  else
    if v_event.approval_required then
      v_status := 'pending';
    else
      v_status := 'approved';
    end if;
  end if;

  v_reg_code := 'CF-' || upper(substr(encode(gen_random_bytes(5), 'hex'), 1, 8));
  v_nonce := coalesce(nullif(trim(p_qr_nonce), ''), encode(gen_random_bytes(16), 'hex'));

  insert into public.registrations (
    event_id,
    participant_id,
    participant_email_snapshot,
    participant_name_snapshot,
    team_id,
    registration_code,
    qr_nonce,
    status,
    consent_accepted,
    reviewed_at
  ) values (
    p_event_id,
    p_participant_id,
    v_profile.email,
    coalesce(nullif(trim(v_profile.full_name), ''), v_profile.email),
    p_team_id,
    v_reg_code,
    v_nonce,
    v_status,
    p_consent_accepted,
    case when v_status = 'approved' then now() else null end
  )
  returning id into v_reg_id;

  -- Insert structured answers
  for v_answer in select * from jsonb_array_elements(coalesce(p_answers, '[]'::jsonb))
  loop
    insert into public.registration_answers (
      registration_id,
      field_id,
      field_key,
      field_label_snapshot,
      value_text,
      value_json,
      file_path
    ) values (
      v_reg_id,
      nullif(v_answer ->> 'field_id', '')::uuid,
      v_answer ->> 'field_key',
      coalesce(v_answer ->> 'field_label_snapshot', v_answer ->> 'field_key'),
      v_answer ->> 'value_text',
      v_answer -> 'value_json',
      v_answer ->> 'file_path'
    );
  end loop;

  -- Insert waitlist entry if waitlisted
  if v_status = 'waitlisted' then
    select coalesce(max(position), 0) + 1 into v_waitlist_pos
    from public.waitlist_entries
    where event_id = p_event_id;

    insert into public.waitlist_entries (event_id, registration_id, position, status)
    values (p_event_id, v_reg_id, v_waitlist_pos, 'waiting');
  end if;

  -- In-app notification
  insert into public.notifications (user_id, event_id, type, title, message, action_url)
  values (
    p_participant_id,
    p_event_id,
    case when v_status = 'waitlisted' then 'waitlist_moved' else 'registration_confirmed' end,
    case
      when v_status = 'approved' then 'Registration Confirmed: ' || v_event.title
      when v_status = 'waitlisted' then 'Added to Waitlist: ' || v_event.title
      else 'Registration Received: ' || v_event.title
    end,
    case
      when v_status = 'approved' then 'Your registration (' || v_reg_code || ') is confirmed. Your QR pass is ready.'
      when v_status = 'waitlisted' then 'Event capacity is currently full. You are on the waitlist (' || v_reg_code || ').'
      else 'Your registration (' || v_reg_code || ') is pending organizer approval.'
    end,
    '/my-events/' || v_reg_id::text || '/pass'
  );

  -- Audit log
  insert into public.audit_logs (actor_id, actor_email, institution_id, event_id, action, entity_type, entity_id, metadata)
  values (
    p_participant_id,
    v_profile.email,
    v_event.institution_id,
    p_event_id,
    'registration.created',
    'registration',
    v_reg_id::text,
    jsonb_build_object('status', v_status, 'registration_code', v_reg_code)
  );

  return jsonb_build_object(
    'registration_id', v_reg_id,
    'registration_code', v_reg_code,
    'status', v_status
  );
end;
$$;

-- 5. Validated Event Status Transition RPC
create or replace function public.transition_event_status(
  p_event_id uuid,
  p_new_status text
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event public.events%rowtype;
  v_allowed boolean := false;
begin
  select * into v_event from public.events where id = p_event_id and deleted_at is null for update;
  if not found then
    raise exception 'Event not found';
  end if;

  if v_event.status = p_new_status then
    return v_event.status;
  end if;

  v_allowed := case v_event.status
    when 'draft' then p_new_status in ('published', 'registration_open', 'cancelled', 'archived')
    when 'published' then p_new_status in ('registration_open', 'registration_closed', 'ongoing', 'cancelled', 'draft')
    when 'registration_open' then p_new_status in ('registration_closed', 'ongoing', 'cancelled')
    when 'registration_closed' then p_new_status in ('registration_open', 'ongoing', 'completed', 'cancelled')
    when 'ongoing' then p_new_status in ('completed', 'cancelled')
    when 'completed' then p_new_status in ('archived')
    when 'cancelled' then p_new_status in ('archived')
    when 'archived' then false
    else false
  end;

  if not v_allowed then
    raise exception 'Invalid event status transition from % to %', v_event.status, p_new_status;
  end if;

  update public.events
  set
    status = p_new_status,
    published_at = case when published_at is null and p_new_status in ('published', 'registration_open') then now() else published_at end
  where id = p_event_id;

  insert into public.audit_logs (actor_id, institution_id, event_id, action, entity_type, entity_id, metadata)
  values (
    auth.uid(),
    v_event.institution_id,
    p_event_id,
    'event.status_transition',
    'event',
    p_event_id::text,
    jsonb_build_object('from', v_event.status, 'to', p_new_status)
  );

  return p_new_status;
end;
$$;

-- 6. Atomic Check-In RPC
create or replace function public.record_check_in(
  p_registration_id uuid,
  p_staff_id uuid,
  p_session_id uuid default null,
  p_method text default 'qr',
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reg public.registrations%rowtype;
  v_event public.events%rowtype;
  v_existing_checkin uuid;
  v_checkin_id uuid;
begin
  select * into v_reg from public.registrations where id = p_registration_id for update;
  if not found then
    raise exception 'Registration not found';
  end if;

  if v_reg.status <> 'approved' then
    raise exception 'Registration is not approved (current status: %)', v_reg.status;
  end if;

  select * into v_event from public.events where id = v_reg.event_id and deleted_at is null;
  if not found or v_event.status in ('cancelled', 'draft') then
    raise exception 'Event is not active for check-in';
  end if;

  if p_session_id is null then
    select id into v_existing_checkin
    from public.attendance_records
    where registration_id = p_registration_id and session_id is null and status = 'checked_in'
    limit 1;
  else
    select id into v_existing_checkin
    from public.attendance_records
    where registration_id = p_registration_id and session_id = p_session_id and status = 'checked_in'
    limit 1;
  end if;

  if v_existing_checkin is not null then
    raise exception 'Participant is already checked in';
  end if;

  insert into public.attendance_records (
    event_id,
    session_id,
    registration_id,
    checked_in_by,
    check_in_method,
    status,
    notes
  ) values (
    v_reg.event_id,
    p_session_id,
    p_registration_id,
    p_staff_id,
    p_method,
    'checked_in',
    p_notes
  )
  returning id into v_checkin_id;

  insert into public.audit_logs (actor_id, institution_id, event_id, action, entity_type, entity_id, metadata)
  values (
    p_staff_id,
    v_event.institution_id,
    v_reg.event_id,
    'attendance.checked_in',
    'attendance',
    v_checkin_id::text,
    jsonb_build_object('registration_id', p_registration_id, 'session_id', p_session_id, 'method', p_method)
  );

  return jsonb_build_object(
    'attendance_id', v_checkin_id,
    'registration_code', v_reg.registration_code,
    'participant_name', v_reg.participant_name_snapshot,
    'checked_in_at', now()
  );
end;
$$;

-- 7. Atomic Join Team by Invite Code RPC
create or replace function public.join_team_by_code(
  p_invite_code text,
  p_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_team public.teams%rowtype;
  v_event public.events%rowtype;
  v_member_count integer;
  v_already_member boolean;
begin
  if auth.uid() is null or auth.uid() <> p_user_id then
    raise exception 'Unauthorized';
  end if;

  select * into v_team from public.teams where invite_code = upper(trim(p_invite_code)) for update;
  if not found then
    raise exception 'Invalid team invitation code';
  end if;

  if v_team.status <> 'forming' then
    raise exception 'This team is no longer accepting new members';
  end if;

  select * into v_event from public.events where id = v_team.event_id;

  select exists(
    select 1 from public.team_members tm
    join public.teams t on t.id = tm.team_id
    where t.event_id = v_team.event_id and tm.user_id = p_user_id and tm.status = 'active'
  ) into v_already_member;

  if v_already_member then
    raise exception 'You are already a member of a team for this event';
  end if;

  select count(*) into v_member_count
  from public.team_members
  where team_id = v_team.id and status = 'active';

  if v_member_count >= v_event.max_team_size then
    raise exception 'Team has reached maximum capacity (%)', v_event.max_team_size;
  end if;

  insert into public.team_members (team_id, user_id, role, status)
  values (v_team.id, p_user_id, 'member', 'active');

  insert into public.notifications (user_id, event_id, type, title, message, action_url)
  values (
    v_team.leader_id,
    v_team.event_id,
    'team_accepted',
    'New Team Member Joined: ' || v_team.name,
    'A participant joined your team using the invitation code.',
    '/teams'
  );

  return jsonb_build_object('team_id', v_team.id, 'team_name', v_team.name, 'event_id', v_team.event_id);
end;
$$;