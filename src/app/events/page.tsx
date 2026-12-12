import Link from "next/link";
import { Calendar } from "lucide-react";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { PublicHeader } from "@/components/layout/public-header";
import { EventCard, type EventCardData } from "@/components/events/event-card";
import { EmptyState } from "@/components/layout/empty-state";
import { Button, Card, Input, Select } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";

export default async function EventsDiscoveryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const q = params.q?.trim() ?? "";
  const mode = params.mode ?? "";
  const category = params.category ?? "";
  const department = params.department ?? "";
  const status = params.status ?? "";
  const sort = params.sort ?? "soonest";
  const page = Math.max(1, Number(params.page ?? "1") || 1);
  const pageSize = 12;

  let events: EventCardData[] = [];
  let total = 0;
  let categories: Array<{ id: string; name: string }> = [];
  let departments: Array<{ id: string; name: string }> = [];

  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    const [{ data: catData }, { data: depData }] = await Promise.all([
      supabase.from("event_categories").select("id, name").eq("is_active", true).order("name"),
      supabase.from("departments").select("id, name").eq("status", "active").order("name"),
    ]);
    categories = catData ?? [];
    departments = depData ?? [];

    let query = supabase
      .from("events")
      .select(
        "id, slug, title, short_summary, event_type, delivery_mode, venue_name, start_at, end_at, max_capacity, is_paid, fee_amount, fee_currency, status, organizer_name",
        { count: "exact" }
      )
      .in("status", ["published", "registration_open", "registration_closed", "ongoing", "completed"])
      .eq("visibility", "public")
      .is("deleted_at", null);

    if (q) query = query.ilike("title", `%${q}%`);
    if (mode) query = query.eq("delivery_mode", mode);
    if (category) query = query.eq("category_id", category);
    if (department) query = query.eq("department_id", department);
    if (status) query = query.eq("status", status);

    if (sort === "latest") {
      query = query.order("created_at", { ascending: false });
    } else {
      query = query.order("start_at", { ascending: true });
    }

    const from = (page - 1) * pageSize;
    const { data, count } = await query.range(from, from + pageSize - 1);
    events = (data ?? []) as EventCardData[];
    total = count ?? 0;
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="min-h-screen bg-slate-50">
      <PublicHeader />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Event Directory</h1>
          <p className="mt-1 text-sm text-slate-600">
            Search and filter published events across departments and categories.
          </p>
        </div>

        <Card className="p-4">
          <form method="get" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <Input
              name="q"
              defaultValue={q}
              placeholder="Search events..."
              className="lg:col-span-2"
            />
            <Select name="category" defaultValue={category}>
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Select name="department" defaultValue={department}>
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>
            <Select name="mode" defaultValue={mode}>
              <option value="">Any Mode</option>
              <option value="offline">Offline</option>
              <option value="online">Online</option>
              <option value="hybrid">Hybrid</option>
            </Select>
            <div className="flex gap-2">
              <Select name="sort" defaultValue={sort}>
                <option value="soonest">Soonest</option>
                <option value="latest">Newest</option>
              </Select>
              <Button type="submit" variant="secondary">
                Filter
              </Button>
            </div>
          </form>
        </Card>

        {events.length === 0 ? (
          <EmptyState
            icon={<Calendar className="h-5 w-5" />}
            title="No matching events found"
            description="Try adjusting your search or filters, or check back after organizers publish new events."
            action={
              <Link href="/events">
                <Button variant="outline" size="sm">
                  Reset Filters
                </Button>
              </Link>
            }
          />
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {events.map((ev) => (
                <EventCard key={ev.id} event={ev} />
              ))}
            </div>

            {totalPages > 1 ? (
              <div className="flex items-center justify-between pt-4 text-xs text-slate-600">
                <span>
                  Page {page} of {totalPages} ({total} events)
                </span>
                <div className="flex gap-2">
                  {page > 1 ? (
                    <Link href={`/events?page=${page - 1}&q=${encodeURIComponent(q)}`}>
                      <Button variant="outline" size="sm">
                        Previous
                      </Button>
                    </Link>
                  ) : null}
                  {page < totalPages ? (
                    <Link href={`/events?page=${page + 1}&q=${encodeURIComponent(q)}`}>
                      <Button variant="outline" size="sm">
                        Next
                      </Button>
                    </Link>
                  ) : null}
                </div>
              </div>
            ) : null}
          </>
        )}
      </main>
    </div>
  );
}