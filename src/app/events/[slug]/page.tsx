import Link from "next/link";
import { notFound } from "next/navigation";
import { Calendar, Clock, Mail, MapPin, Phone, Users, Video } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext } from "@/lib/auth/permissions";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import { PublicHeader } from "@/components/layout/public-header";
import { Alert, Badge, Button, Card } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";

export default async function EventDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const supabase = await createClient();
  const ctx = await getAuthContext();

  const { data: ev } = await supabase
    .from("events")
    .select("*")
    .eq("slug", slug)
    .is("deleted_at", null)
    .maybeSingle();

  if (!ev) notFound();

  const [{ data: sessions }, { data: faqs }, { count: regCount }, { data: myReg }] =
    await Promise.all([
      supabase
        .from("event_sessions")
        .select("*")
        .eq("event_id", ev.id)
        .order("start_at", { ascending: true }),
      supabase
        .from("event_faqs")
        .select("*")
        .eq("event_id", ev.id)
        .order("sort_order", { ascending: true }),
      supabase
        .from("registrations")
        .select("id", { count: "exact", head: true })
        .eq("event_id", ev.id)
        .in("status", ["approved", "pending"]),
      ctx
        ? supabase
            .from("registrations")
            .select("id, status, registration_code")
            .eq("event_id", ev.id)
            .eq("participant_id", ctx.userId)
            .neq("status", "cancelled")
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

  const seatsTaken = regCount ?? 0;
  const remaining =
    ev.max_capacity !== null ? Math.max(0, ev.max_capacity - seatsTaken) : null;
  const canRegister = ["published", "registration_open"].includes(ev.status);

  return (
    <div className="min-h-screen bg-slate-50">
      <PublicHeader />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-6">
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Main Column */}
          <div className="lg:col-span-2 space-y-6">
            <Card className="p-6 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="info">{ev.event_type}</Badge>
                <Badge tone={canRegister ? "success" : "neutral"}>
                  {ev.status.replace(/_/g, " ")}
                </Badge>
                <Badge tone="neutral">{ev.participation_mode} participation</Badge>
              </div>
              <h1 className="text-2xl font-semibold text-slate-900">{ev.title}</h1>
              {ev.short_summary ? (
                <p className="text-sm text-slate-600">{ev.short_summary}</p>
              ) : null}
              <div className="border-t border-slate-200 pt-4 text-sm text-slate-700 whitespace-pre-line">
                {ev.description}
              </div>
            </Card>

            {ev.eligibility_criteria || ev.participation_rules ? (
              <Card className="p-6 space-y-4">
                {ev.eligibility_criteria ? (
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">Eligibility Criteria</h2>
                    <p className="mt-1 text-sm text-slate-600 whitespace-pre-line">
                      {ev.eligibility_criteria}
                    </p>
                  </div>
                ) : null}
                {ev.participation_rules ? (
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">Participation Rules</h2>
                    <p className="mt-1 text-sm text-slate-600 whitespace-pre-line">
                      {ev.participation_rules}
                    </p>
                  </div>
                ) : null}
              </Card>
            ) : null}

            <Card className="p-6 space-y-4">
              <h2 className="text-base font-semibold text-slate-900">Event Schedule</h2>
              {!sessions || sessions.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No individual sub-sessions published yet. Main event runs{" "}
                  {formatDateTime(ev.start_at)} to {formatDateTime(ev.end_at)}.
                </p>
              ) : (
                <div className="divide-y divide-slate-200">
                  {sessions.map((s) => (
                    <div key={s.id} className="py-3 first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-slate-900">{s.title}</h3>
                        <span className="text-xs text-slate-500">
                          {formatDateTime(s.start_at)} &ndash; {formatDateTime(s.end_at, "HH:mm")}
                        </span>
                      </div>
                      {s.description ? (
                        <p className="mt-1 text-xs text-slate-600">{s.description}</p>
                      ) : null}
                      <div className="mt-1.5 flex flex-wrap gap-3 text-xs text-slate-500">
                        {s.venue_room ? <span>Room: {s.venue_room}</span> : null}
                        {s.speaker_name ? <span>Speaker: {s.speaker_name}</span> : null}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {faqs && faqs.length > 0 ? (
              <Card className="p-6 space-y-4">
                <h2 className="text-base font-semibold text-slate-900">
                  Frequently Asked Questions
                </h2>
                <div className="space-y-3">
                  {faqs.map((faq) => (
                    <div key={faq.id} className="border-b border-slate-100 pb-3 last:border-0 last:pb-0">
                      <div className="text-sm font-medium text-slate-900">{faq.question}</div>
                      <div className="mt-1 text-xs text-slate-600">{faq.answer}</div>
                    </div>
                  ))}
                </div>
              </Card>
            ) : null}
          </div>

          {/* Sidebar */}
          <div className="space-y-4">
            <Card className="p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <span className="text-xs font-medium text-slate-500">Participation Fee</span>
                <span className="text-base font-semibold text-slate-900">
                  {ev.is_paid ? formatCurrency(ev.fee_amount, ev.fee_currency) : "Free"}
                </span>
              </div>

              <div className="space-y-2.5 text-xs text-slate-600">
                <div className="flex items-start gap-2">
                  <Calendar className="mt-0.5 h-4 w-4 text-slate-400" />
                  <div>
                    <div className="font-medium text-slate-800">Event Dates</div>
                    <div>{formatDateTime(ev.start_at)}</div>
                    <div>to {formatDateTime(ev.end_at)}</div>
                  </div>
                </div>
                {ev.registration_close_at ? (
                  <div className="flex items-start gap-2">
                    <Clock className="mt-0.5 h-4 w-4 text-slate-400" />
                    <div>
                      <div className="font-medium text-slate-800">Registration Deadline</div>
                      <div>{formatDateTime(ev.registration_close_at)}</div>
                    </div>
                  </div>
                ) : null}
                <div className="flex items-start gap-2">
                  {ev.delivery_mode === "online" ? (
                    <Video className="mt-0.5 h-4 w-4 text-slate-400" />
                  ) : (
                    <MapPin className="mt-0.5 h-4 w-4 text-slate-400" />
                  )}
                  <div>
                    <div className="font-medium text-slate-800 capitalize">
                      {ev.delivery_mode} Venue
                    </div>
                    <div>{ev.venue_name || "Details shared upon confirmation"}</div>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <Users className="mt-0.5 h-4 w-4 text-slate-400" />
                  <div>
                    <div className="font-medium text-slate-800">Capacity</div>
                    <div>
                      {ev.max_capacity !== null
                        ? `${remaining} of ${ev.max_capacity} seats remaining`
                        : "Unlimited capacity"}
                    </div>
                  </div>
                </div>
              </div>

              {myReg ? (
                <div className="space-y-2 pt-2">
                  <Alert tone="success">
                    You are registered ({myReg.registration_code}) &middot;{" "}
                    <strong className="capitalize">{myReg.status}</strong>
                  </Alert>
                  <Link href={`/my-events/${myReg.id}/pass`} className="block">
                    <Button className="w-full" variant="secondary">
                      View Registration &amp; QR Pass
                    </Button>
                  </Link>
                </div>
              ) : canRegister ? (
                <Link href={`/events/${ev.slug}/register`} className="block pt-2">
                  <Button className="w-full" variant="primary">
                    {remaining === 0 && ev.waitlist_enabled
                      ? "Join Waitlist"
                      : "Register Now"}
                  </Button>
                </Link>
              ) : (
                <Alert tone="info">Registration is currently closed for this event.</Alert>
              )}
            </Card>

            <Card className="p-5 space-y-2 text-xs text-slate-600">
              <div className="text-sm font-semibold text-slate-900">Organizer Contact</div>
              <div className="font-medium text-slate-800">{ev.organizer_name}</div>
              {ev.contact_email ? (
                <div className="flex items-center gap-2">
                  <Mail className="h-3.5 w-3.5 text-slate-400" />
                  <span>{ev.contact_email}</span>
                </div>
              ) : null}
              {ev.contact_phone ? (
                <div className="flex items-center gap-2">
                  <Phone className="h-3.5 w-3.5 text-slate-400" />
                  <span>{ev.contact_phone}</span>
                </div>
              ) : null}
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}