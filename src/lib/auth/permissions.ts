import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import type { Profile, RoleKey } from "@/types/database";

export interface UserMembership {
  id: string;
  role_key: RoleKey;
  institution_id: string | null;
  department_id: string | null;
  status: string;
}

export interface EventStaffAssignment {
  event_id: string;
  role_key: RoleKey;
}

export interface AuthContext {
  userId: string;
  email: string;
  profile: Profile | null;
  memberships: UserMembership[];
  eventStaff: EventStaffAssignment[];
}

export function hasPlatformRole(ctx: AuthContext, roles: RoleKey[]): boolean {
  return ctx.memberships.some(
    (m) => m.status === "active" && roles.includes(m.role_key)
  );
}

export function isSuperAdmin(ctx: AuthContext): boolean {
  return ctx.memberships.some(
    (m) => m.status === "active" && m.role_key === "super_admin"
  );
}

export function hasInstitutionRole(
  ctx: AuthContext,
  institutionId: string,
  roles: RoleKey[]
): boolean {
  if (isSuperAdmin(ctx)) return true;
  return ctx.memberships.some(
    (m) =>
      m.status === "active" &&
      m.institution_id === institutionId &&
      roles.includes(m.role_key)
  );
}

export function canAccessOrganizerPortal(ctx: AuthContext): boolean {
  if (
    hasPlatformRole(ctx, [
      "super_admin",
      "institution_admin",
      "event_admin",
      "event_coordinator",
      "registration_manager",
      "check_in_staff",
    ])
  ) {
    return true;
  }
  return ctx.eventStaff.length > 0;
}

export function canAccessAdminPortal(ctx: AuthContext): boolean {
  return hasPlatformRole(ctx, ["super_admin", "institution_admin"]);
}

export function canManageEvent(
  ctx: AuthContext,
  eventId: string,
  institutionId: string,
  allowedEventRoles: RoleKey[] = ["event_admin", "event_coordinator"]
): boolean {
  if (isSuperAdmin(ctx)) return true;
  if (hasInstitutionRole(ctx, institutionId, ["institution_admin", "event_admin"])) {
    return true;
  }
  return ctx.eventStaff.some(
    (es) => es.event_id === eventId && allowedEventRoles.includes(es.role_key)
  );
}

export async function getAuthContext(): Promise<AuthContext | null> {
  if (!isSupabaseConfigured()) return null;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const [{ data: profile }, { data: membershipsRaw }, { data: staffRaw }] =
    await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
      supabase
        .from("memberships")
        .select("id, institution_id, department_id, status, roles!inner(key)")
        .eq("user_id", user.id)
        .eq("status", "active"),
      supabase
        .from("event_staff")
        .select("event_id, role_key")
        .eq("user_id", user.id),
    ]);

  const memberships: UserMembership[] = (membershipsRaw ?? []).map((row) => {
    const roleObj = row.roles as unknown as { key: RoleKey } | { key: RoleKey }[];
    const roleKey = Array.isArray(roleObj) ? roleObj[0]?.key : roleObj?.key;
    return {
      id: row.id as string,
      role_key: (roleKey ?? "participant") as RoleKey,
      institution_id: row.institution_id as string | null,
      department_id: row.department_id as string | null,
      status: row.status as string,
    };
  });

  const eventStaff: EventStaffAssignment[] = (staffRaw ?? []).map((s) => ({
    event_id: s.event_id as string,
    role_key: s.role_key as RoleKey,
  }));

  return {
    userId: user.id,
    email: user.email ?? "",
    profile: (profile as Profile | null) ?? null,
    memberships,
    eventStaff,
  };
}