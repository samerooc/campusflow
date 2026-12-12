import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext } from "@/lib/auth/permissions";
import { getQrSigningSecret } from "@/lib/env";
import { signQrPassToken } from "@/lib/security/qr-token";
import { PublicHeader } from "@/components/layout/public-header";
import { QrPassCard } from "@/components/registrations/qr-pass-card";
import { Alert, Card } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";

export default async function RegistrationPassPage({
  params,
}: {
  params: Promise<{ registrationId: string }>;
}) {
  const { registrationId } = await params;
  const ctx = await getAuthContext();
  if (!ctx) redirect(`/auth/login?redirectTo=/my-events/${registrationId}/pass`);

  const supabase = await createClient();
  const { data: reg } = await supabase
    .from("registrations")
    .select("*, events!inner(id, title, slug, start_at, venue_name)")
    .eq("id", registrationId)
    .eq("participant_id", ctx.userId)
    .maybeSingle();

  if (!reg) notFound();

  const { data: answers } = await supabase
    .from("registration_answers")
    .select("*")
    .eq("registration_id", reg.id);

  const ev = reg.events as unknown as {
    id: string;
    title: string;
    slug: string;
    start_at: string;
    venue_name: string | null;
  };

  let signedToken: string | null = null;
  let qrSecretMissing = false;
  if (reg.status === "approved") {
    try {
      const secret = getQrSigningSecret();
      signedToken = signQrPassToken(
        { regId: reg.id, eventId: ev.id, nonce: reg.qr_nonce },
        secret
      );
    } catch {
      qrSecretMissing = true;
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <PublicHeader />
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 space-y-6">
        <div>
          <Link href="/my-events" className="text-xs text-slate-500 hover:underline">
            &larr; Back to My Registrations
          </Link>
          <h1 className="mt-2 text-2xl font-semibold text-slate-900">
            Registration Pass &amp; Details
          </h1>
        </div>

        {qrSecretMissing ? (
          <Alert tone="warning">
            Server <code>QR_SIGNING_SECRET</code> is not configured yet. Ask your administrator to set
            it in environment variables.
          </Alert>
        ) : null}

        <div className="grid gap-6 md:grid-cols-2">
          <QrPassCard
            signedToken={signedToken}
            registrationCode={reg.registration_code}
            eventTitle={ev.title}
            participantName={reg.participant_name_snapshot}
            status={reg.status}
            startAt={ev.start_at}
            venueName={ev.venue_name}
          />

          <Card className="p-6 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">Submitted Responses</h2>
            {!answers || answers.length === 0 ? (
              <p className="text-xs text-slate-500">No custom form responses were submitted.</p>
            ) : (
              <dl className="space-y-3 text-xs">
                {answers.map((a) => (
                  <div key={a.id} className="border-b border-slate-100 pb-2 last:border-0">
                    <dt className="font-medium text-slate-500">{a.field_label_snapshot}</dt>
                    <dd className="mt-0.5 text-slate-900">{a.value_text || "—"}</dd>
                  </div>
                ))}
              </dl>
            )}
          </Card>
        </div>
      </main>
    </div>
  );
}