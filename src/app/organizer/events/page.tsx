import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/utils";
import { EmptyState } from "@/components/layout/empty-state";
import { Badge, Button, Card } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";

export default async function OrganizerEventsPage() {
  const supabase = await createClient();
  const { data: events } = await supabase
    .from("events")
    .select("id, title, slug, event_type, delivery_mode, status, start_at, max_capacity")
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Events</h1>
          <p className="text-xs text-slate-500">
            Create, configure, publish, and manage event workflows.
          </p>
        </div>
        <Link href="/organizer/events/new">
          <Button variant="primary">Create Event</Button>
        </Link>
      </div>

      {!events || events.length === 0 ? (
        <EmptyState
          title="No events created"
          description="Use the Event Creation Wizard to configure an event, custom registration form, and schedule."
          action={
            <Link href="/organizer/events/new">
              <Button size="sm">Create Event</Button>
            </Link>
          }
        />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Title</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Mode</th>
                <th className="px-4 py-3">Starts</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {events.map((ev) => (
                <tr key={ev.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-900">{ev.title}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{ev.event_type}</td>
                  <td className="px-4 py-3 text-xs capitalize text-slate-600">
                    {ev.delivery_mode}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {formatDateTime(ev.start_at)}
                  </td>
                  <td className="px-4 py-3">
                    <Badge>{ev.status.replace(/_/g, " ")}</Badge>
                  </td>
                  <td className="px-4 py-3 text-right space-x-2">
                    <Link href={`/organizer/events/${ev.id}`}>
                      <Button variant="outline" size="sm">
                        Manage
                      </Button>
                    </Link>
                    <Link href={`/organizer/events/${ev.id}/report`}>
                      <Button variant="ghost" size="sm">
                        Report
                      </Button>
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}