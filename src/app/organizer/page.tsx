import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext } from "@/lib/auth/permissions";
import { formatDateTime } from "@/lib/utils";
import { EmptyState } from "@/components/layout/empty-state";
import { Badge, Button, Card } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";

export default async function OrganizerDashboardPage() {
  const ctx = await getAuthContext();
  if (!ctx) return null;

  const supabase = await createClient();
  const { data: events } = await supabase
    .from("events")
    .select("id, title, slug, status, start_at")
    .is("deleted_at", null)
    .order("start_at", { ascending: true });

  const eventIds = (events ?? []).map((e) => e.id);

  let regs: Array<{ status: string }> = [];
  let attendanceCount = 0;

  if (eventIds.length > 0) {
    const [{ data: regData }, { count: attCount }] = await Promise.all([
      supabase.from("registrations").select("status").in("event_id", eventIds),
      supabase
        .from("attendance_records")
        .select("id", { count: "exact", head: true })
        .in("event_id", eventIds)
        .eq("status", "checked_in"),
    ]);
    regs = regData ?? [];
    attendanceCount = attCount ?? 0;
  }

  const publishedCount = (events ?? []).filter((e) =>
    ["published", "registration_open", "ongoing"].includes(e.status)
  ).length;
  const pendingCount = regs.filter((r) => r.status === "pending").length;
  const approvedCount = regs.filter((r) => r.status === "approved").length;
  const waitlistedCount = regs.filter((r) => r.status === "waitlisted").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Organizer Overview</h1>
          <p className="text-xs text-slate-500">
            Real-time metrics across events within your authorized scope.
          </p>
        </div>
        <Link href="/organizer/events/new">
          <Button variant="primary">Create Event</Button>
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <div className="text-xs text-slate-500">Events Managed</div>
          <div className="mt-1 text-2xl font-semibold text-slate-900">
            {(events ?? []).length}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">{publishedCount} active/published</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-slate-500">Total Registrations</div>
          <div className="mt-1 text-2xl font-semibold text-slate-900">{regs.length}</div>
          <div className="mt-0.5 text-xs text-amber-700">{pendingCount} pending approval</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-slate-500">Confirmed / Waitlisted</div>
          <div className="mt-1 text-2xl font-semibold text-emerald-700">{approvedCount}</div>
          <div className="mt-0.5 text-xs text-slate-500">{waitlistedCount} waitlisted</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-slate-500">Checked-in Attendance</div>
          <div className="mt-1 text-2xl font-semibold text-slate-900">{attendanceCount}</div>
        </Card>
      </div>

      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">Managed Events</h2>
        {!events || events.length === 0 ? (
          <EmptyState
            title="No events yet"
            description="Create your first event using the 5-step Event Creation Wizard."
            action={
              <Link href="/organizer/events/new">
                <Button size="sm">Create First Event</Button>
              </Link>
            }
          />
        ) : (
          <Card className="divide-y divide-slate-200">
            {events.slice(0, 8).map((ev) => (
              <div key={ev.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <div className="font-medium text-slate-900">{ev.title}</div>
                  <div className="text-xs text-slate-500">{formatDateTime(ev.start_at)}</div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge>{ev.status.replace(/_/g, " ")}</Badge>
                  <Link href={`/organizer/events/${ev.id}`}>
                    <Button variant="outline" size="sm">
                      Manage
                    </Button>
                  </Link>
                </div>
              </div>
            ))}
          </Card>
        )}
      </div>
    </div>
  );
}