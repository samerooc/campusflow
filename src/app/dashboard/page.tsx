import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext } from "@/lib/auth/permissions";
import { formatDateTime } from "@/lib/utils";
import { PublicHeader } from "@/components/layout/public-header";
import { EmptyState } from "@/components/layout/empty-state";
import { Badge, Button, Card } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";

export default async function ParticipantDashboardPage() {
  const ctx = await getAuthContext();
  if (!ctx) redirect("/auth/login?redirectTo=/dashboard");

  const supabase = await createClient();
  const [{ data: myRegs }, { data: upcomingEvents }, { data: notifications }] =
    await Promise.all([
      supabase
        .from("registrations")
        .select("id, registration_code, status, submitted_at, events!inner(id, title, slug, start_at, venue_name, status)")
        .eq("participant_id", ctx.userId)
        .order("submitted_at", { ascending: false })
        .limit(8),
      supabase
        .from("events")
        .select("id, title, slug, start_at, delivery_mode, status")
        .in("status", ["published", "registration_open"])
        .eq("visibility", "public")
        .is("deleted_at", null)
        .order("start_at", { ascending: true })
        .limit(4),
      supabase
        .from("notifications")
        .select("*")
        .eq("user_id", ctx.userId)
        .order("created_at", { ascending: false })
        .limit(5),
    ]);

  const regs = myRegs ?? [];
  const approvedCount = regs.filter((r) => r.status === "approved").length;
  const pendingCount = regs.filter((r) => r.status === "pending").length;

  return (
    <div className="min-h-screen bg-slate-50">
      <PublicHeader />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">
              Welcome, {ctx.profile?.full_name || ctx.email}
            </h1>
            <p className="text-sm text-slate-600">
              Manage your event registrations, QR passes, teams, and notifications.
            </p>
          </div>
          <Link href="/events">
            <Button variant="primary">Discover Events</Button>
          </Link>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Card className="p-4">
            <div className="text-xs text-slate-500">Total Registrations</div>
            <div className="mt-1 text-2xl font-semibold text-slate-900">{regs.length}</div>
          </Card>
          <Card className="p-4">
            <div className="text-xs text-slate-500">Approved Passes</div>
            <div className="mt-1 text-2xl font-semibold text-emerald-700">{approvedCount}</div>
          </Card>
          <Card className="p-4">
            <div className="text-xs text-slate-500">Pending Approvals</div>
            <div className="mt-1 text-2xl font-semibold text-amber-700">{pendingCount}</div>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">My Recent Registrations</h2>
              <Link href="/my-events" className="text-xs font-medium text-[var(--brand-accent)] hover:underline">
                View all &rarr;
              </Link>
            </div>
            {regs.length === 0 ? (
              <EmptyState
                title="No registrations yet"
                description="Browse available college events and submit your first registration."
                action={
                  <Link href="/events">
                    <Button variant="outline" size="sm">
                      Browse Events
                    </Button>
                  </Link>
                }
              />
            ) : (
              <Card className="divide-y divide-slate-200">
                {regs.map((r) => {
                  const ev = r.events as unknown as {
                    title: string;
                    slug: string;
                    start_at: string;
                  };
                  return (
                    <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <div>
                        <Link
                          href={`/events/${ev.slug}`}
                          className="text-sm font-semibold text-slate-900 hover:underline"
                        >
                          {ev.title}
                        </Link>
                        <div className="mt-0.5 text-xs text-slate-500">
                          {r.registration_code} &middot; {formatDateTime(ev.start_at)}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge
                          tone={
                            r.status === "approved"
                              ? "success"
                              : r.status === "rejected"
                              ? "danger"
                              : r.status === "waitlisted"
                              ? "warning"
                              : "neutral"
                          }
                        >
                          {r.status}
                        </Badge>
                        <Link href={`/my-events/${r.id}/pass`}>
                          <Button variant="outline" size="sm">
                            Pass
                          </Button>
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </Card>
            )}
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Recent Notifications</h2>
              <Link href="/notifications" className="text-xs font-medium text-[var(--brand-accent)] hover:underline">
                All &rarr;
              </Link>
            </div>
            <Card className="divide-y divide-slate-200">
              {!notifications || notifications.length === 0 ? (
                <div className="p-4 text-xs text-slate-500">No notifications yet.</div>
              ) : (
                notifications.map((n) => (
                  <div key={n.id} className="p-3.5 text-xs">
                    <div className="font-medium text-slate-900">{n.title}</div>
                    <div className="mt-0.5 text-slate-600">{n.message}</div>
                  </div>
                ))
              )}
            </Card>

            <h2 className="text-base font-semibold text-slate-900 pt-2">Available Events</h2>
            <Card className="divide-y divide-slate-200">
              {!upcomingEvents || upcomingEvents.length === 0 ? (
                <div className="p-4 text-xs text-slate-500">No open events right now.</div>
              ) : (
                upcomingEvents.map((ev) => (
                  <Link
                    key={ev.id}
                    href={`/events/${ev.slug}`}
                    className="block p-3.5 hover:bg-slate-50"
                  >
                    <div className="text-sm font-medium text-slate-900">{ev.title}</div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      {formatDateTime(ev.start_at)} &middot; {ev.delivery_mode}
                    </div>
                  </Link>
                ))
              )}
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}