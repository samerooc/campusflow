import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/utils";
import { Button, Card } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";

export default async function EventReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: ev } = await supabase
    .from("events")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (!ev) notFound();

  const [{ data: regs }, { data: attendance }] = await Promise.all([
    supabase
      .from("registrations")
      .select("id, registration_code, participant_name_snapshot, participant_email_snapshot, status, submitted_at")
      .eq("event_id", id)
      .order("submitted_at", { ascending: true }),
    supabase
      .from("attendance_records")
      .select("registration_id, checked_in_at, check_in_method")
      .eq("event_id", id)
      .eq("status", "checked_in"),
  ]);

  const attMap = new Map(
    (attendance ?? []).map((a) => [a.registration_id, a])
  );
  const totalRegs = (regs ?? []).length;
  const approvedRegs = (regs ?? []).filter((r) => r.status === "approved").length;
  const checkedInCount = attMap.size;

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex items-center justify-between no-print">
        <h1 className="text-xl font-semibold text-slate-900">Event Report</h1>
        <div className="flex gap-2">
          <a href={`/api/reports/export?eventId=${id}`}>
            <Button variant="outline" size="sm">
              Export Attendance CSV
            </Button>
          </a>
          <a href={`/api/registrations/export?eventId=${id}`}>
            <Button variant="primary" size="sm">
              Export Registrations CSV
            </Button>
          </a>
        </div>
      </div>

      <Card className="p-6 space-y-4">
        <div className="border-b border-slate-200 pb-4">
          <h2 className="text-lg font-semibold text-slate-900">{ev.title}</h2>
          <p className="text-xs text-slate-500">
            {formatDateTime(ev.start_at)} &ndash; {formatDateTime(ev.end_at)} &middot; Organizer:{" "}
            {ev.organizer_name}
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3 text-sm">
          <div className="rounded border border-slate-200 p-3">
            <div className="text-xs text-slate-500">Total Registrations</div>
            <div className="mt-1 text-xl font-semibold">{totalRegs}</div>
          </div>
          <div className="rounded border border-slate-200 p-3">
            <div className="text-xs text-slate-500">Approved</div>
            <div className="mt-1 text-xl font-semibold text-emerald-700">{approvedRegs}</div>
          </div>
          <div className="rounded border border-slate-200 p-3">
            <div className="text-xs text-slate-500">Checked-in Attendance</div>
            <div className="mt-1 text-xl font-semibold">{checkedInCount}</div>
          </div>
        </div>

        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
            <tr>
              <th className="px-3 py-2">Code</th>
              <th className="px-3 py-2">Participant</th>
              <th className="px-3 py-2">Email</th>
              <th className="px-3 py-2">Reg Status</th>
              <th className="px-3 py-2">Attendance</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {(regs ?? []).map((r) => {
              const att = attMap.get(r.id);
              return (
                <tr key={r.id}>
                  <td className="px-3 py-2 font-mono">{r.registration_code}</td>
                  <td className="px-3 py-2 font-medium">{r.participant_name_snapshot}</td>
                  <td className="px-3 py-2">{r.participant_email_snapshot}</td>
                  <td className="px-3 py-2 capitalize">{r.status}</td>
                  <td className="px-3 py-2">
                    {att ? `Checked in (${att.check_in_method})` : "Not checked in"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </div>
  );
}