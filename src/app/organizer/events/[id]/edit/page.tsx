import { notFound } from "next/navigation";
import { createClient, getCurrentUserContext } from "@/lib/supabase/server";
import { EventForm } from "@/components/EventForm";
import type { EventCategory, EventRecord, RegistrationField } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function EditEventPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await getCurrentUserContext();
  if (!user || !user.institutionId) return null;

  const supabase = await createClient();

  const [{ data: eventData }, { data: categories }, { data: formRow }] = await Promise.all([
    supabase
      .from("events")
      .select("*")
      .eq("id", id)
      .is("deleted_at", null)
      .maybeSingle(),
    supabase
      .from("event_categories")
      .select("*")
      .eq("institution_id", user.institutionId)
      .eq("is_active", true)
      .order("name"),
    supabase
      .from("registration_forms")
      .select("id")
      .eq("event_id", id)
      .maybeSingle(),
  ]);

  if (!eventData) notFound();

  let fields: RegistrationField[] = [];
  if (formRow?.id) {
    const { data: fieldsData } = await supabase
      .from("registration_fields")
      .select("*")
      .eq("form_id", formRow.id)
      .order("sort_order", { ascending: true });
    fields = (fieldsData as RegistrationField[] | null) ?? [];
  }

  return (
    <EventForm
      userId={user.userId}
      institutionId={user.institutionId}
      institutionName={user.institutionName || user.fullName}
      categories={(categories as EventCategory[] | null) ?? []}
      existingEvent={eventData as EventRecord}
      existingFields={fields}
    />
  );
}