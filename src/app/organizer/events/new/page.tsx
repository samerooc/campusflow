import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { EventWizard } from "@/components/events/event-wizard";
import { Alert, Button } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";

export default async function NewEventPage() {
  const supabase = await createClient();
  const [{ data: institutions }, { data: departments }, { data: categories }] =
    await Promise.all([
      supabase.from("institutions").select("id, name").eq("is_active", true).order("name"),
      supabase.from("departments").select("id, name").eq("status", "active").order("name"),
      supabase.from("event_categories").select("id, name").eq("is_active", true).order("name"),
    ]);

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Create New Event</h1>
        <p className="text-xs text-slate-500">
          Configure event details, dynamic registration fields, schedule sessions, and publishing status.
        </p>
      </div>

      {!institutions || institutions.length === 0 ? (
        <Alert tone="warning" title="No Institution Configured">
          Create an institution in the{" "}
          <Link href="/admin/institutions" className="font-semibold underline">
            Admin Portal
          </Link>{" "}
          before creating events.
          <div className="mt-3">
            <Link href="/admin/institutions">
              <Button size="sm" variant="outline">
                Go to Institution Setup
              </Button>
            </Link>
          </div>
        </Alert>
      ) : (
        <EventWizard
          institutions={institutions}
          departments={departments ?? []}
          categories={categories ?? []}
        />
      )}
    </div>
  );
}