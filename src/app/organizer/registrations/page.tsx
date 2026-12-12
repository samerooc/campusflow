import { createClient } from "@/lib/supabase/server";
import { RegistrationsTable, type RegistrationRow } from "@/components/registrations/registrations-table";

export const dynamic = "force-dynamic";

export default async function OrganizerRegistrationsPage() {
  const supabase = await createClient();

  const [{ data: events }, { data: regs }] = await Promise.all([
    supabase.from("events").select("id, title").is("deleted_at", null).order("start_at", { ascending: false }),
    supabase
      .from("registrations")
      .select(
        "id, event_id, registration_code, participant_name_snapshot, participant_email_snapshot, status, internal_notes, submitted_at, events!inner(title), registration_answers(field_label_snapshot, value_text)"
      )
      .order("submitted_at", { ascending: false })
      .limit(300),
  ]);

  const rows: RegistrationRow[] = (regs ?? []).map((r) => ({
    id: r.id,
    event_id: r.event_id,
    event_title: (r.events as unknown as { title: string }).title,
    registration_code: r.registration_code,
    participant_name_snapshot: r.participant_name_snapshot,
    participant_email_snapshot: r.participant_email_snapshot,
    status: r.status,
    internal_notes: r.internal_notes,
    submitted_at: r.submitted_at,
    answers:
      (r.registration_answers as unknown as Array<{
        field_label_snapshot: string;
        value_text: string | null;
      }>) ?? [],
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Registration Management</h1>
        <p className="text-xs text-slate-500">
          Review submissions, inspect custom form answers, approve or reject participants, and export CSV.
        </p>
      </div>
      <RegistrationsTable rows={rows} events={events ?? []} />
    </div>
  );
}