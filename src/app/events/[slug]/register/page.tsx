import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext } from "@/lib/auth/permissions";
import { PublicHeader } from "@/components/layout/public-header";
import { DynamicRegistrationForm } from "@/components/events/dynamic-registration-form";
import { Alert, Button, Card } from "@/components/ui/primitives";
import type { RegistrationField } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function EventRegisterPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const ctx = await getAuthContext();

  if (!ctx) {
    redirect(`/auth/login?redirectTo=${encodeURIComponent(`/events/${slug}/register`)}`);
  }

  const supabase = await createClient();
  const { data: ev } = await supabase
    .from("events")
    .select("*")
    .eq("slug", slug)
    .is("deleted_at", null)
    .maybeSingle();

  if (!ev) notFound();

  const [{ data: existingReg }, { data: form }, { data: teamsRaw }] = await Promise.all([
    supabase
      .from("registrations")
      .select("id, registration_code, status")
      .eq("event_id", ev.id)
      .eq("participant_id", ctx.userId)
      .neq("status", "cancelled")
      .maybeSingle(),
    supabase
      .from("registration_forms")
      .select("*")
      .eq("event_id", ev.id)
      .maybeSingle(),
    supabase
      .from("team_members")
      .select("team_id, teams!inner(id, name, event_id)")
      .eq("user_id", ctx.userId)
      .eq("status", "active"),
  ]);

  let fields: RegistrationField[] = [];
  if (form) {
    const { data: fData } = await supabase
      .from("registration_fields")
      .select("*")
      .eq("form_id", form.id)
      .order("sort_order", { ascending: true });
    fields = (fData ?? []) as RegistrationField[];
  }

  const eventTeams = (teamsRaw ?? [])
    .map((tm) => tm.teams as unknown as { id: string; name: string; event_id: string })
    .filter((t) => t.event_id === ev.id)
    .map((t) => ({ id: t.id, name: t.name, memberCount: 1 }));

  return (
    <div className="min-h-screen bg-slate-50">
      <PublicHeader />
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 space-y-6">
        <div>
          <Link href={`/events/${ev.slug}`} className="text-xs text-slate-500 hover:underline">
            &larr; Back to {ev.title}
          </Link>
          <h1 className="mt-2 text-2xl font-semibold text-slate-900">
            Register: {ev.title}
          </h1>
        </div>

        {existingReg ? (
          <Card className="p-6 space-y-4">
            <Alert tone="info">
              You already have an active registration ({existingReg.registration_code}) with status{" "}
              <strong className="capitalize">{existingReg.status}</strong>.
            </Alert>
            <Link href={`/my-events/${existingReg.id}/pass`}>
              <Button>View Registration &amp; QR Pass</Button>
            </Link>
          </Card>
        ) : (
          <DynamicRegistrationForm
            eventId={ev.id}
            eventTitle={ev.title}
            participationMode={ev.participation_mode}
            minTeamSize={ev.min_team_size}
            maxTeamSize={ev.max_team_size}
            fields={fields}
            consentStatement={form?.consent_statement ?? null}
            confirmationMessage={form?.confirmation_message ?? null}
            userTeams={eventTeams}
            userId={ctx.userId}
          />
        )}
      </main>
    </div>
  );
}