import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createClient, getCurrentUserContext } from "@/lib/supabase/server";
import { RegistrationsManager } from "@/components/RegistrationsManager";
import type { EventRecord, RegistrationRecord } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function EventRegistrationsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await getCurrentUserContext();
  if (!user) return null;

  const supabase = await createClient();

  const { data: eventData } = await supabase
    .from("events")
    .select("*")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();

  if (!eventData) notFound();
  const event = eventData as EventRecord;

  const { data: regData } = await supabase
    .from("registrations")
    .select("*, team:teams(id, name), answers:registration_answers(*)")
    .eq("event_id", event.id)
    .order("submitted_at", { ascending: false });

  const registrations = (regData as RegistrationRecord[] | null) ?? [];

  return (
    <div className="space-y-4">
      <div className="mx-auto max-w-6xl">
        <Link
          href="/organizer/events"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to events
        </Link>
      </div>
      <RegistrationsManager
        title={`${event.title} — Participants`}
        subtitle={`Manage registrations for ${event.title}.`}
        initialRegistrations={registrations}
      />
    </div>
  );
}