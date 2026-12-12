import { createClient } from "@/lib/supabase/server";
import { AnalyticsCharts } from "@/components/analytics/analytics-charts";
import { Card } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";

export default async function OrganizerAnalyticsPage() {
  const supabase = await createClient();
  const [{ data: events }, { data: regs }, { data: attendance }] = await Promise.all([
    supabase.from("events").select("id, title").is("deleted_at", null),
    supabase.from("registrations").select("event_id, status, submitted_at"),
    supabase.from("attendance_records").select("event_id, status").eq("status", "checked_in"),
  ]);

  const dailyMap = new Map<string, number>();
  for (const r of regs ?? []) {
    const day = r.submitted_at.slice(0, 10);
    dailyMap.set(day, (dailyMap.get(day) ?? 0) + 1);
  }
  const dailyRegistrations = Array.from(dailyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, count]) => ({ date, count }));

  const eventBreakdown = (events ?? []).map((ev) => ({
    name: ev.title.length > 18 ? ev.title.slice(0, 18) + "…" : ev.title,
    registrations: (regs ?? []).filter((r) => r.event_id === ev.id).length,
    attendance: (attendance ?? []).filter((a) => a.event_id === ev.id).length,
  }));

  const totalRegs = (regs ?? []).length;
  const approved = (regs ?? []).filter((r) => r.status === "approved").length;
  const checkedIn = (attendance ?? []).length;
  const attendanceRate = approved > 0 ? Math.round((checkedIn / approved) * 100) : 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Analytics &amp; Reports</h1>
        <p className="text-xs text-slate-500">
          Database-driven participation, approval, and attendance metrics.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <Card className="p-4">
          <div className="text-xs text-slate-500">Total Registrations</div>
          <div className="mt-1 text-2xl font-semibold">{totalRegs}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-slate-500">Approved</div>
          <div className="mt-1 text-2xl font-semibold text-emerald-700">{approved}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-slate-500">Checked In</div>
          <div className="mt-1 text-2xl font-semibold">{checkedIn}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-slate-500">Attendance Rate</div>
          <div className="mt-1 text-2xl font-semibold">{attendanceRate}%</div>
        </Card>
      </div>

      <AnalyticsCharts
        dailyRegistrations={dailyRegistrations}
        eventBreakdown={eventBreakdown}
      />
    </div>
  );
}