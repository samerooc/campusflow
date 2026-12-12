import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/utils";
import { Badge, Button, Card } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";

export default async function AdminEventsOversightPage() {
  const supabase = await createClient();
  const { data: events } = await supabase
    .from("events")
    .select("id, title, status, start_at, institutions(name)")
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Event Oversight</h1>
        <p className="text-xs text-slate-500">
          Inspect all events across authorized institutions.
        </p>
      </div>

      <Card className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
            <tr>
              <th className="px-4 py-3">Event</th>
              <th className="px-4 py-3">Institution</th>
              <th className="px-4 py-3">Starts</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Manage</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {(events ?? []).length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                  No events found.
                </td>
              </tr>
            ) : (
              (events ?? []).map((ev) => {
                const inst = ev.institutions as unknown as { name: string } | null;
                return (
                  <tr key={ev.id}>
                    <td className="px-4 py-3 font-medium">{ev.title}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{inst?.name}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {formatDateTime(ev.start_at)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge>{ev.status.replace(/_/g, " ")}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link href={`/organizer/events/${ev.id}`}>
                        <Button variant="outline" size="sm">
                          Open
                        </Button>
                      </Link>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </Card>
    </div>
  );
}