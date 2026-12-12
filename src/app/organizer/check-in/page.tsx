import { createClient } from "@/lib/supabase/server";
import { QrScannerWorkspace } from "@/components/check-in/qr-scanner-workspace";
import { EmptyState } from "@/components/layout/empty-state";

export const dynamic = "force-dynamic";

export default async function OrganizerCheckInPage() {
  const supabase = await createClient();
  const { data: events } = await supabase
    .from("events")
    .select("id, title, event_sessions(id, title)")
    .in("status", ["published", "registration_open", "registration_closed", "ongoing"])
    .is("deleted_at", null)
    .order("start_at", { ascending: true });

  const formatted = (events ?? []).map((e) => ({
    id: e.id,
    title: e.title,
    sessions: (e.event_sessions as unknown as Array<{ id: string; title: string }>) ?? [],
  }));

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">QR Check-in &amp; Attendance</h1>
        <p className="text-xs text-slate-500">
          Scan participant QR passes or enter registration codes manually. All passes are verified
          against server-side cryptographic signatures and database state.
        </p>
      </div>

      {formatted.length === 0 ? (
        <EmptyState
          title="No active events for check-in"
          description="Publish an event first to enable QR check-in operations."
        />
      ) : (
        <QrScannerWorkspace events={formatted} />
      )}
    </div>
  );
}