import Link from "next/link";
import { Calendar, LayoutDashboard, Shield, Users } from "lucide-react";
import { canAccessAdminPortal, canAccessOrganizerPortal, getAuthContext } from "@/lib/auth/permissions";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { Button } from "@/components/ui/primitives";

export async function PublicHeader() {
  const ctx = await getAuthContext();
  let unreadCount = 0;
  let institutionName = "CampusFlow";

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const { data: inst } = await supabase
        .from("institutions")
        .select("name, short_name")
        .eq("is_active", true)
        .limit(1)
        .maybeSingle();
      if (inst) {
        institutionName = inst.short_name || inst.name;
      }

      if (ctx) {
        const { count } = await supabase
          .from("notifications")
          .select("id", { count: "exact", head: true })
          .eq("user_id", ctx.userId)
          .eq("is_read", false);
        unreadCount = count ?? 0;
      }
    } catch {
      // Ignore during unconfigured state
    }
  }

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2 font-semibold text-slate-900">
            <span className="flex h-7 w-7 items-center justify-center rounded bg-[var(--brand-accent)] text-xs font-bold text-white">
              CF
            </span>
            <span className="text-sm tracking-tight">{institutionName}</span>
          </Link>
          <nav className="hidden items-center gap-1 md:flex">
            <Link
              href="/events"
              className="rounded-md px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            >
              Events
            </Link>
            {ctx ? (
              <>
                <Link
                  href="/dashboard"
                  className="rounded-md px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                >
                  Dashboard
                </Link>
                <Link
                  href="/my-events"
                  className="rounded-md px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                >
                  My Registrations
                </Link>
                <Link
                  href="/teams"
                  className="rounded-md px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                >
                  Teams
                </Link>
              </>
            ) : null}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          {ctx ? (
            <>
              {canAccessOrganizerPortal(ctx) ? (
                <Link href="/organizer">
                  <Button variant="outline" size="sm">
                    <Calendar className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Organizer</span>
                  </Button>
                </Link>
              ) : null}
              {canAccessAdminPortal(ctx) ? (
                <Link href="/admin">
                  <Button variant="outline" size="sm">
                    <Shield className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Admin</span>
                  </Button>
                </Link>
              ) : null}
              <NotificationBell unreadCount={unreadCount} />
              <Link
                href="/profile"
                className="inline-flex h-9 items-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Users className="h-3.5 w-3.5 text-slate-500" />
                <span className="hidden sm:inline max-w-[120px] truncate">
                  {ctx.profile?.full_name || ctx.email}
                </span>
              </Link>
            </>
          ) : (
            <>
              <Link href="/auth/login">
                <Button variant="outline" size="sm">
                  Sign in
                </Button>
              </Link>
              <Link href="/auth/register">
                <Button variant="primary" size="sm">
                  Create Account
                </Button>
              </Link>
            </>
          )}
        </div>
      </div>
      {ctx ? (
        <div className="flex items-center gap-2 overflow-x-auto border-t border-slate-100 px-4 py-1.5 text-xs md:hidden">
          <Link href="/events" className="whitespace-nowrap px-2 py-1 font-medium text-slate-600">
            Events
          </Link>
          <Link href="/dashboard" className="whitespace-nowrap px-2 py-1 font-medium text-slate-600">
            <LayoutDashboard className="mr-1 inline h-3 w-3" />
            Dashboard
          </Link>
          <Link href="/my-events" className="whitespace-nowrap px-2 py-1 font-medium text-slate-600">
            My Events
          </Link>
          <Link href="/teams" className="whitespace-nowrap px-2 py-1 font-medium text-slate-600">
            Teams
          </Link>
        </div>
      ) : null}
    </header>
  );
}