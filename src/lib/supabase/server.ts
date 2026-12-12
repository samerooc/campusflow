import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { UserContext, UserRoleKey } from "@/lib/types";

export function isSupabaseConfiguredServer(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  return Boolean(
    url &&
      key &&
      url.startsWith("https://") &&
      !url.includes("your-project-ref") &&
      !key.includes("your-supabase-anon-key")
  );
}

export async function createClient() {
  const cookieStore = await cookies();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://placeholder.supabase.co";
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    "placeholder-anon-key";

  return createServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options?: CookieOptions }[]) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // Server Component read-only context; middleware handles cookie refresh.
        }
      },
    },
  });
}

const ORGANIZER_ROLES = new Set<UserRoleKey>([
  "super_admin",
  "institution_admin",
  "event_admin",
  "event_coordinator",
  "registration_manager",
]);

export async function getCurrentUserContext(): Promise<UserContext | null> {
  if (!isSupabaseConfiguredServer()) return null;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, email, full_name, phone, primary_institution_id")
    .eq("id", user.id)
    .maybeSingle();

  const { data: membership } = await supabase
    .from("memberships")
    .select("institution_id, role:roles(key)")
    .eq("user_id", user.id)
    .eq("status", "active")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  const roleObj = Array.isArray(membership?.role) ? membership.role[0] : membership?.role;
  const metaRole = (user.user_metadata?.role as UserRoleKey | undefined) ?? "participant";
  const roleKey: UserRoleKey = (roleObj?.key as UserRoleKey | undefined) ?? metaRole;
  const institutionId = membership?.institution_id ?? profile?.primary_institution_id ?? null;

  let institutionName: string | null = null;
  if (institutionId) {
    const { data: inst } = await supabase
      .from("institutions")
      .select("name")
      .eq("id", institutionId)
      .maybeSingle();
    institutionName = inst?.name ?? null;
  }

  return {
    userId: user.id,
    email: profile?.email ?? user.email ?? "",
    fullName: profile?.full_name || (user.user_metadata?.full_name as string) || user.email?.split("@")[0] || "User",
    phone: profile?.phone ?? null,
    roleKey,
    institutionId,
    institutionName,
    isOrganizer: ORGANIZER_ROLES.has(roleKey),
  };
}