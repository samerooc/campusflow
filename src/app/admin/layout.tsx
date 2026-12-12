import { redirect } from "next/navigation";
import { canAccessAdminPortal, getAuthContext } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { PortalShell, type NavItem } from "@/components/layout/portal-shell";

const ADMIN_NAV: NavItem[] = [
  { label: "Overview", href: "/admin", icon: "dashboard" },
  { label: "Institutions", href: "/admin/institutions", icon: "institutions" },
  { label: "Departments", href: "/admin/departments", icon: "departments" },
  { label: "Users & Roles", href: "/admin/users", icon: "users" },
  { label: "Event Oversight", href: "/admin/events", icon: "calendar" },
  { label: "Audit Logs", href: "/admin/audit-logs", icon: "audit" },
  { label: "Settings", href: "/admin/settings", icon: "settings" },
];

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ctx = await getAuthContext();
  if (!ctx) redirect("/auth/login?redirectTo=/admin");
  if (!canAccessAdminPortal(ctx)) redirect("/dashboard");

  const supabase = await createClient();
  const { count } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", ctx.userId)
    .eq("is_read", false);

  return (
    <PortalShell
      portalTitle="Admin Portal"
      navItems={ADMIN_NAV}
      userEmail={ctx.email}
      userName={ctx.profile?.full_name}
      unreadNotifications={count ?? 0}
    >
      {children}
    </PortalShell>
  );
}