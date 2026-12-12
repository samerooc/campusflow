import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Button, Card } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";

export default async function AdminOverviewPage() {
  const supabase = await createClient();
  const [{ count: instCount }, { count: deptCount }, { count: userCount }, { count: eventCount }] =
    await Promise.all([
      supabase.from("institutions").select("id", { count: "exact", head: true }),
      supabase.from("departments").select("id", { count: "exact", head: true }),
      supabase.from("profiles").select("id", { count: "exact", head: true }),
      supabase.from("events").select("id", { count: "exact", head: true }).is("deleted_at", null),
    ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Platform Administration</h1>
          <p className="text-xs text-slate-500">
            Manage institutions, departments, role assignments, and security audit logs.
          </p>
        </div>
        <Link href="/admin/institutions">
          <Button variant="primary" size="sm">
            Configure Institution
          </Button>
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <div className="text-xs text-slate-500">Institutions</div>
          <div className="mt-1 text-2xl font-semibold">{instCount ?? 0}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-slate-500">Departments</div>
          <div className="mt-1 text-2xl font-semibold">{deptCount ?? 0}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-slate-500">Registered Users</div>
          <div className="mt-1 text-2xl font-semibold">{userCount ?? 0}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-slate-500">Total Events</div>
          <div className="mt-1 text-2xl font-semibold">{eventCount ?? 0}</div>
        </Card>
      </div>
    </div>
  );
}