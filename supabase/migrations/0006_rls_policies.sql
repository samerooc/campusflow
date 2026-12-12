-- 0006_rls_policies.sql
-- Strict Row Level Security (RLS) across all tables and Storage

-- Helper functions (SECURITY DEFINER to avoid recursive RLS evaluation)
create or replace function public.is_super_admin()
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
    where m.user_id = auth.uid()
      and r.key = 'super_admin'
      and m.status = 'active'
  );
$$;

create or replace function public.has_institution_role(p_institution_id uuid, p_role_keys text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_super_admin() or exists (
    select 1
    from public.memberships m
    join public.roles r on r.id = m.role_id
    where m.user_id = auth.uid()
      and m.institution_id = p_institution_id
      and r.key = any(p_role_keys)
      and m.status = 'active'
  );
$$;

create or replace function public.is_event_staff(p_event_id uuid, p_role_keys text[] default null)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_super_admin()
    or exists (
      select 1
      from public.events e
      where e.id = p_event_id
        and public.has_institution_role(e.institution_id, array['institution_admin', 'event_admin'])
    )
    or exists (
      select 1
      from public.event_staff es
      where es.event_id = p_event_id
        and es.user_id = auth.uid()
        and (p_role_keys is null or es.role_key = any(p_role_keys))
    );
$$;

-- Enable RLS on all tables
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

-- Institutions
create policy "Public read active institutions" on public.institutions
  for select using (is_active = true and deleted_at is null);
create policy "Super admin manage institutions" on public.institutions
  for all using (public.is_super_admin()) with check (public.is_super_admin());
create policy "Institution admin update own institution" on public.institutions
  for update using (public.has_institution_role(id, array['institution_admin']))
  with check (public.has_institution_role(id, array['institution_admin']));

-- Institution settings
create policy "Public read institution settings" on public.institution_settings
  for select using (true);
create policy "Institution admin manage settings" on public.institution_settings
  for all using (public.has_institution_role(institution_id, array['institution_admin']))
  with check (public.has_institution_role(institution_id, array['institution_admin']));

-- Departments & Academic sessions & Categories
create policy "Public read active departments" on public.departments
  for select using (status = 'active' or public.has_institution_role(institution_id, array['institution_admin','event_admin']));
create policy "Institution admin manage departments" on public.departments
  for all using (public.has_institution_role(institution_id, array['institution_admin']))
  with check (public.has_institution_role(institution_id, array['institution_admin']));

create policy "Public read academic sessions" on public.academic_sessions
  for select using (true);
create policy "Institution admin manage academic sessions" on public.academic_sessions
  for all using (public.has_institution_role(institution_id, array['institution_admin']))
  with check (public.has_institution_role(institution_id, array['institution_admin']));

create policy "Public read event categories" on public.event_categories
  for select using (is_active = true or public.has_institution_role(institution_id, array['institution_admin','event_admin']));
create policy "Admin manage event categories" on public.event_categories
  for all using (public.has_institution_role(institution_id, array['institution_admin','event_admin']))
  with check (public.has_institution_role(institution_id, array['institution_admin','event_admin']));

-- Profiles
create policy "Users read own profile" on public.profiles
  for select using (auth.uid() = id or public.is_super_admin());
create policy "Users update own profile" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);
create policy "Institution admin read institution profiles" on public.profiles
  for select using (
    primary_institution_id is not null
    and public.has_institution_role(primary_institution_id, array['institution_admin'])
  );

-- Roles & Permissions (read-only for authenticated)
create policy "Authenticated read roles" on public.roles
  for select to authenticated using (true);
create policy "Authenticated read permissions" on public.permissions
  for select to authenticated using (true);
create policy "Authenticated read role_permissions" on public.role_permissions
  for select to authenticated using (true);

-- Memberships
create policy "Users read own memberships" on public.memberships
  for select using (auth.uid() = user_id);
create policy "Admins manage memberships" on public.memberships
  for all using (
    public.is_super_admin()
    or (institution_id is not null and public.has_institution_role(institution_id, array['institution_admin']))
  )
  with check (
    public.is_super_admin()
    or (institution_id is not null and public.has_institution_role(institution_id, array['institution_admin']))
  );

-- Events
create policy "Public read published public events" on public.events
  for select using (
    deleted_at is null and (
      (visibility = 'public' and status in ('published','registration_open','registration_closed','ongoing','completed'))
      or (visibility = 'institution_only' and status in ('published','registration_open','registration_closed','ongoing','completed')
          and exists (select 1 from public.profiles p where p.id = auth.uid() and p.primary_institution_id = events.institution_id))
      or created_by = auth.uid()
      or public.is_event_staff(id, null)
    )
  );

create policy "Authorized users create events" on public.events
  for insert with check (
    auth.uid() = created_by
    and public.has_institution_role(institution_id, array['institution_admin','event_admin','event_coordinator'])
  );

create policy "Authorized staff update events" on public.events
  for update using (public.is_event_staff(id, array['event_admin','event_coordinator']))
  with check (public.is_event_staff(id, array['event_admin','event_coordinator']));

create policy "Admins delete events" on public.events
  for delete using (public.has_institution_role(institution_id, array['institution_admin','event_admin']));

-- Event Staff
create policy "Event staff view staff list" on public.event_staff
  for select using (user_id = auth.uid() or public.is_event_staff(event_id, null));
create policy "Event admins manage event staff" on public.event_staff
  for all using (public.is_event_staff(event_id, array['event_admin']))
  with check (public.is_event_staff(event_id, array['event_admin']));

-- Sessions, FAQs, Documents, Forms, Fields
create policy "Public read event sessions" on public.event_sessions
  for select using (exists (select 1 from public.events e where e.id = event_id and e.deleted_at is null));
create policy "Event staff manage sessions" on public.event_sessions
  for all using (public.is_event_staff(event_id, array['event_admin','event_coordinator']))
  with check (public.is_event_staff(event_id, array['event_admin','event_coordinator']));

create policy "Public read event faqs" on public.event_faqs
  for select using (true);
create policy "Event staff manage faqs" on public.event_faqs
  for all using (public.is_event_staff(event_id, array['event_admin','event_coordinator']))
  with check (public.is_event_staff(event_id, array['event_admin','event_coordinator']));

create policy "Public read event documents" on public.event_documents
  for select using (true);
create policy "Event staff manage documents" on public.event_documents
  for all using (public.is_event_staff(event_id, array['event_admin','event_coordinator']))
  with check (public.is_event_staff(event_id, array['event_admin','event_coordinator']));

create policy "Public read registration forms" on public.registration_forms
  for select using (true);
create policy "Event staff manage registration forms" on public.registration_forms
  for all using (public.is_event_staff(event_id, array['event_admin','event_coordinator']))
  with check (public.is_event_staff(event_id, array['event_admin','event_coordinator']));

create policy "Public read registration fields" on public.registration_fields
  for select using (true);
create policy "Event staff manage registration fields" on public.registration_fields
  for all using (
    exists (
      select 1 from public.registration_forms rf
      where rf.id = form_id and public.is_event_staff(rf.event_id, array['event_admin','event_coordinator'])
    )
  )
  with check (
    exists (
      select 1 from public.registration_forms rf
      where rf.id = form_id and public.is_event_staff(rf.event_id, array['event_admin','event_coordinator'])
    )
  );

-- Teams, Members, Invitations
create policy "Members and event staff read teams" on public.teams
  for select using (
    leader_id = auth.uid()
    or exists (select 1 from public.team_members tm where tm.team_id = id and tm.user_id = auth.uid())
    or public.is_event_staff(event_id, array['event_admin','event_coordinator','registration_manager'])
  );
create policy "Authenticated users create teams" on public.teams
  for insert with check (auth.uid() = leader_id);
create policy "Leader or staff update teams" on public.teams
  for update using (leader_id = auth.uid() or public.is_event_staff(event_id, array['event_admin','event_coordinator']));

create policy "Members and staff read team members" on public.team_members
  for select using (
    user_id = auth.uid()
    or exists (select 1 from public.teams t where t.id = team_id and (t.leader_id = auth.uid() or public.is_event_staff(t.event_id, null)))
  );
create policy "Leader manage team members" on public.team_members
  for all using (
    user_id = auth.uid()
    or exists (select 1 from public.teams t where t.id = team_id and (t.leader_id = auth.uid() or public.is_event_staff(t.event_id, array['event_admin','event_coordinator'])))
  );

create policy "Involved users read team invitations" on public.team_invitations
  for select using (
    invited_by = auth.uid()
    or invited_user_id = auth.uid()
    or lower(invited_email) = lower((select email from public.profiles where id = auth.uid()))
  );
create policy "Team leader create invitations" on public.team_invitations
  for insert with check (
    invited_by = auth.uid()
    and exists (select 1 from public.teams t where t.id = team_id and t.leader_id = auth.uid())
  );
create policy "Invitee or leader update invitations" on public.team_invitations
  for update using (
    invited_by = auth.uid()
    or invited_user_id = auth.uid()
    or lower(invited_email) = lower((select email from public.profiles where id = auth.uid()))
  );

-- Registrations & Answers & Waitlist
create policy "Participants read own registrations" on public.registrations
  for select using (participant_id = auth.uid());
create policy "Event staff read event registrations" on public.registrations
  for select using (public.is_event_staff(event_id, null));
create policy "Participants cancel own registration" on public.registrations
  for update using (participant_id = auth.uid())
  with check (participant_id = auth.uid() and status = 'cancelled');
create policy "Event staff manage registrations" on public.registrations
  for update using (public.is_event_staff(event_id, array['event_admin','event_coordinator','registration_manager']));

create policy "Participants read own answers" on public.registration_answers
  for select using (
    exists (select 1 from public.registrations r where r.id = registration_id and r.participant_id = auth.uid())
  );
create policy "Event staff read registration answers" on public.registration_answers
  for select using (
    exists (select 1 from public.registrations r where r.id = registration_id and public.is_event_staff(r.event_id, array['event_admin','event_coordinator','registration_manager']))
  );

create policy "Participants read own waitlist" on public.waitlist_entries
  for select using (
    exists (select 1 from public.registrations r where r.id = registration_id and r.participant_id = auth.uid())
    or public.is_event_staff(event_id, array['event_admin','event_coordinator','registration_manager'])
  );

-- Attendance
create policy "Participants read own attendance" on public.attendance_records
  for select using (
    exists (select 1 from public.registrations r where r.id = registration_id and r.participant_id = auth.uid())
  );
create policy "Event staff read and record attendance" on public.attendance_records
  for all using (public.is_event_staff(event_id, array['event_admin','event_coordinator','check_in_staff']))
  with check (public.is_event_staff(event_id, array['event_admin','event_coordinator','check_in_staff']));

-- Announcements, Notifications, Preferences
create policy "Public read event announcements" on public.announcements
  for select using (true);
create policy "Event staff manage announcements" on public.announcements
  for all using (public.is_event_staff(event_id, array['event_admin','event_coordinator']))
  with check (public.is_event_staff(event_id, array['event_admin','event_coordinator']));

create policy "Users read and update own notifications" on public.notifications
  for select using (user_id = auth.uid());
create policy "Users mark own notifications read" on public.notifications
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "Users manage own notification preferences" on public.notification_preferences
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Audit logs (read-only for admins)
create policy "Admins read audit logs" on public.audit_logs
  for select using (
    public.is_super_admin()
    or (institution_id is not null and public.has_institution_role(institution_id, array['institution_admin']))
  );

-- Integration settings
create policy "Admins manage integration settings" on public.integration_settings
  for all using (
    public.is_super_admin()
    or (institution_id is not null and public.has_institution_role(institution_id, array['institution_admin']))
  )
  with check (
    public.is_super_admin()
    or (institution_id is not null and public.has_institution_role(institution_id, array['institution_admin']))
  );

-- Storage bucket & policies
insert into storage.buckets (id, name, public)
values ('campusflow-uploads', 'campusflow-uploads', false)
on conflict (id) do nothing;

create policy "Authenticated users upload to own folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'campusflow-uploads' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "Users read own uploads or staff read event uploads" on storage.objects
  for select to authenticated
  using (bucket_id = 'campusflow-uploads' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.is_super_admin()
  ));