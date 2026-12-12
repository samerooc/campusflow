import { createClient } from "@/lib/supabase/server";
import { assignUserRoleAction } from "@/lib/actions/admin";
import type { RoleKey } from "@/types/database";
import { Badge, Button, Card, Input, Label, Select } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  const supabase = await createClient();
  const [{ data: institutions }, { data: memberships }] = await Promise.all([
    supabase.from("institutions").select("id, name").eq("is_active", true).order("name"),
    supabase
      .from("memberships")
      .select("id, status, profiles!inner(email, full_name), roles!inner(key, name), institutions(name)")
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  async function handleAssign(formData: FormData) {
    "use server";
    const inst = String(formData.get("institution_id") ?? "");
    await assignUserRoleAction({
      email: String(formData.get("email") ?? ""),
      role_key: String(formData.get("role_key") ?? "event_coordinator") as RoleKey,
      institution_id: inst || null,
    });
  }

  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Users &amp; Role Assignments</h1>
        <p className="text-xs text-slate-500">
          Assign scoped roles to registered users within an institution or across the platform.
        </p>
      </div>

      <Card className="p-5">
        <form action={handleAssign} className="grid gap-3 sm:grid-cols-3">
          <div>
            <Label>User Email *</Label>
            <Input name="email" type="email" required placeholder="organizer@institution.edu" />
          </div>
          <div>
            <Label>Role *</Label>
            <Select name="role_key" defaultValue="event_coordinator">
              <option value="institution_admin">Institution Admin</option>
              <option value="event_admin">Event Admin</option>
              <option value="event_coordinator">Event Coordinator</option>
              <option value="registration_manager">Registration Manager</option>
              <option value="check_in_staff">Check-in Staff</option>
              <option value="super_admin">Super Admin</option>
            </Select>
          </div>
          <div>
            <Label>Institution Scope</Label>
            <Select name="institution_id">
              <option value="">Platform-wide (Super Admin)</option>
              {(institutions ?? []).map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="sm:col-span-3">
            <Button type="submit">Assign Role</Button>
          </div>
        </form>
      </Card>

      <Card className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
            <tr>
              <th className="px-4 py-3">User</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Scope</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {(memberships ?? []).map((m) => {
              const prof = m.profiles as unknown as { email: string; full_name: string };
              const role = m.roles as unknown as { name: string };
              const inst = m.institutions as unknown as { name: string } | null;
              return (
                <tr key={m.id}>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{prof.full_name || prof.email}</div>
                    <div className="text-xs text-slate-500">{prof.email}</div>
                  </td>
                  <td className="px-4 py-3 text-xs font-medium">{role.name}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {inst?.name ?? "Platform-wide"}
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={m.status === "active" ? "success" : "neutral"}>{m.status}</Badge>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </div>
  );
}