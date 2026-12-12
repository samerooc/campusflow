import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  addEventSessionAction,
  assignEventStaffAction,
  deleteEventSessionAction,
  transitionEventStatusAction,
} from "@/lib/actions/events";
import { ALLOWED_EVENT_TRANSITIONS } from "@/lib/validation/event";
import { formatDateTime } from "@/lib/utils";
import type { EventStatus, RegistrationField } from "@/types/database";
import { FormBuilder } from "@/components/events/form-builder";
import { Badge, Button, Card, Input, Label, Select } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";

export default async function OrganizerEventManagePage({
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
    .is("deleted_at", null)
    .maybeSingle();

  if (!ev) notFound();

  const [{ data: form }, { data: sessions }, { data: staff }] = await Promise.all([
    supabase.from("registration_forms").select("*").eq("event_id", id).maybeSingle(),
    supabase
      .from("event_sessions")
      .select("*")
      .eq("event_id", id)
      .order("start_at", { ascending: true }),
    supabase
      .from("event_staff")
      .select("id, role_key, profiles!inner(email, full_name)")
      .eq("event_id", id),
  ]);

  let fields: Omit<RegistrationField, "id" | "form_id">[] = [];
  if (form) {
    const { data: fData } = await supabase
      .from("registration_fields")
      .select("*")
      .eq("form_id", form.id)
      .order("sort_order", { ascending: true });
    fields = (fData ?? []) as Omit<RegistrationField, "id" | "form_id">[];
  }

  const nextStatuses = ALLOWED_EVENT_TRANSITIONS[ev.status as EventStatus] ?? [];

  async function handleStatus(formData: FormData) {
    "use server";
    const status = String(formData.get("status") ?? "") as EventStatus;
    if (status) await transitionEventStatusAction(id, status);
  }

  async function handleAddSession(formData: FormData) {
    "use server";
    await addEventSessionAction(id, {
      title: String(formData.get("title") ?? ""),
      start_at: String(formData.get("start_at") ?? ""),
      end_at: String(formData.get("end_at") ?? ""),
      venue_room: String(formData.get("venue_room") ?? "") || null,
      speaker_name: String(formData.get("speaker_name") ?? "") || null,
    });
  }

  async function handleDeleteSession(formData: FormData) {
    "use server";
    const sid = String(formData.get("sessionId") ?? "");
    if (sid) await deleteEventSessionAction(id, sid);
  }

  async function handleAssignStaff(formData: FormData) {
    "use server";
    await assignEventStaffAction(
      id,
      String(formData.get("email") ?? ""),
      String(formData.get("role_key") ?? "check_in_staff") as
        | "event_admin"
        | "event_coordinator"
        | "registration_manager"
        | "check_in_staff"
    );
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold text-slate-900">{ev.title}</h1>
            <Badge>{ev.status.replace(/_/g, " ")}</Badge>
          </div>
          <p className="text-xs text-slate-500">
            {formatDateTime(ev.start_at)} &ndash; {formatDateTime(ev.end_at)}
          </p>
        </div>
        <div className="flex gap-2">
          <Link href={`/events/${ev.slug}`}>
            <Button variant="outline" size="sm">
              Public Page
            </Button>
          </Link>
          <Link href={`/organizer/events/${id}/report`}>
            <Button variant="outline" size="sm">
              Printable Report
            </Button>
          </Link>
        </div>
      </div>

      {/* Status Workflow */}
      <Card className="p-5 space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">Workflow Status Transitions</h2>
        <div className="flex flex-wrap gap-2">
          {nextStatuses.length === 0 ? (
            <span className="text-xs text-slate-500">No further transitions available.</span>
          ) : (
            nextStatuses.map((ns) => (
              <form key={ns} action={handleStatus}>
                <input type="hidden" name="status" value={ns} />
                <Button type="submit" variant="outline" size="sm" className="capitalize">
                  Move to {ns.replace(/_/g, " ")}
                </Button>
              </form>
            ))
          )}
        </div>
      </Card>

      {/* Dynamic Form Builder */}
      <Card className="p-5">
        <FormBuilder
          eventId={id}
          initialConsent={form?.consent_statement ?? ""}
          initialConfirmation={form?.confirmation_message ?? ""}
          initialFields={fields}
        />
      </Card>

      {/* Schedule Sessions */}
      <Card className="p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900">Schedule &amp; Sessions</h2>
        {sessions && sessions.length > 0 ? (
          <div className="divide-y divide-slate-200">
            {sessions.map((s) => (
              <div key={s.id} className="flex items-center justify-between py-2.5 text-xs">
                <div>
                  <div className="font-semibold text-slate-900">{s.title}</div>
                  <div className="text-slate-500">
                    {formatDateTime(s.start_at)} &ndash; {formatDateTime(s.end_at, "HH:mm")}
                    {s.venue_room ? ` · ${s.venue_room}` : ""}
                    {s.speaker_name ? ` · ${s.speaker_name}` : ""}
                  </div>
                </div>
                <form action={handleDeleteSession}>
                  <input type="hidden" name="sessionId" value={s.id} />
                  <Button type="submit" variant="ghost" size="sm">
                    Remove
                  </Button>
                </form>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-500">No sessions added yet.</p>
        )}
        <form action={handleAddSession} className="grid gap-3 border-t border-slate-200 pt-4 sm:grid-cols-2">
          <Input name="title" required placeholder="Session title" />
          <Input name="venue_room" placeholder="Room / Venue" />
          <Input name="start_at" type="datetime-local" required />
          <Input name="end_at" type="datetime-local" required />
          <Input name="speaker_name" placeholder="Speaker / Instructor" />
          <Button type="submit" variant="outline" size="sm">
            Add Session
          </Button>
        </form>
      </Card>

      {/* Event Staff */}
      <Card className="p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900">Assigned Event Staff</h2>
        <div className="divide-y divide-slate-200 text-xs">
          {(staff ?? []).map((st) => {
            const p = st.profiles as unknown as { email: string; full_name: string };
            return (
              <div key={st.id} className="flex items-center justify-between py-2">
                <span>
                  <strong>{p.full_name || p.email}</strong> ({p.email})
                </span>
                <Badge>{st.role_key.replace(/_/g, " ")}</Badge>
              </div>
            );
          })}
        </div>
        <form action={handleAssignStaff} className="flex flex-wrap gap-2 border-t border-slate-200 pt-4">
          <Input name="email" type="email" required placeholder="Staff user email" className="w-64" />
          <Select name="role_key" className="w-48">
            <option value="event_coordinator">Event Coordinator</option>
            <option value="registration_manager">Registration Manager</option>
            <option value="check_in_staff">Check-in Staff</option>
            <option value="event_admin">Event Admin</option>
          </Select>
          <Button type="submit" variant="outline" size="sm">
            Assign Staff
          </Button>
        </form>
      </Card>
    </div>
  );
}