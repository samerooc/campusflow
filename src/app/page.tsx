import Link from "next/link";
import { Calendar, ArrowRight, ShieldCheck } from "lucide-react";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { PublicHeader } from "@/components/layout/public-header";
import { EventCard, type EventCardData } from "@/components/events/event-card";
import { EmptyState } from "@/components/layout/empty-state";
import { Alert, Button, Card } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const configured = isSupabaseConfigured();
  let institution: { name: string; city: string | null; country: string | null; website_url: string | null } | null = null;
  let events: EventCardData[] = [];

  if (configured) {
    try {
      const supabase = await createClient();
      const [{ data: instData }, { data: evData }] = await Promise.all([
        supabase
          .from("institutions")
          .select("name, city, country, website_url")
          .eq("is_active", true)
          .limit(1)
          .maybeSingle(),
        supabase
          .from("events")
          .select("id, slug, title, short_summary, event_type, delivery_mode, venue_name, start_at, end_at, max_capacity, is_paid, fee_amount, fee_currency, status, organizer_name")
          .in("status", ["published", "registration_open", "ongoing"])
          .eq("visibility", "public")
          .is("deleted_at", null)
          .order("start_at", { ascending: true })
          .limit(6),
      ]);
      institution = instData;
      events = (evData ?? []) as EventCardData[];
    } catch {
      // Handled by empty state
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <PublicHeader />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-8">
        {!configured ? (
          <Alert tone="warning" title="Database Configuration Required">
            CampusFlow is not connected to a Supabase project yet.{" "}
            <Link href="/setup" className="font-semibold underline">
              Open Setup Guide
            </Link>{" "}
            to configure your environment and initialize the first Super Admin.
          </Alert>
        ) : null}

        <Card className="p-6 sm:p-8">
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="max-w-2xl space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                {institution ? institution.name : "Universal College Event Management"}
              </div>
              <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
                Events, Competitions &amp; Academic Sessions
              </h1>
              <p className="text-sm text-slate-600">
                Discover upcoming institutional events, register with dynamic forms, coordinate teams,
                and access verified QR entry passes.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href="/events">
                <Button variant="primary">
                  Browse Events
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link href="/setup">
                <Button variant="outline">
                  <ShieldCheck className="h-4 w-4" />
                  Platform Setup
                </Button>
              </Link>
            </div>
          </div>
        </Card>

        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900">Upcoming Events</h2>
            <Link href="/events" className="text-xs font-medium text-[var(--brand-accent)] hover:underline">
              View all events &rarr;
            </Link>
          </div>

          {events.length === 0 ? (
            <EmptyState
              icon={<Calendar className="h-5 w-5" />}
              title="No published events yet"
              description="Once an institution administrator or organizer creates and publishes an event, it will appear here automatically."
              action={
                <Link href="/setup">
                  <Button variant="outline" size="sm">
                    Configure Institution &amp; Events
                  </Button>
                </Link>
              }
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {events.map((ev) => (
                <EventCard key={ev.id} event={ev} />
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}