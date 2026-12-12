import { redirect } from "next/navigation";
import { canAccessOrganizerPortal, getAuthContext } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { PortalShell, type NavItem } from "@/components/layout/portal-shell";

const ORGANIZER_NAV: NavItem[] = [
  { label: "Dashboard", href: "/organizer", icon: "dashboard" },
  { label: "Events", href: "/organizer/events", icon: "calendar" },
  { label: "Registrations", href: "/organizer/registrations", icon: "registrations" },
  { label: "QR Check-in", href: "/organizer/check-in", icon: "checkin" },
  { label: "Announcements", href: "/organizer/announcements", icon: "announcements" },
  { label: "Analytics", href: "/organizer/analytics", icon: "analytics" },
];

export default async function OrganizerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ctx = await getAuthContext();
  if (!ctx) redirect("/auth/login?redirectTo=/organizer");
  if (!canAccessOrganizerPortal(ctx)) redirect("/dashboard");

  const supabase = await createClient();
  const { count } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", ctx.userId)
    .eq("is_read", false);

  return (
    <PortalShell
      portalTitle="Organizer Portal"
      navItems={ORGANIZER_NAV}
      userEmail={ctx.email}
      userName={ctx.profile?.full_name}
      unreadNotifications={count ?? 0}
    >
      {children}
    </PortalShell>
  );
}