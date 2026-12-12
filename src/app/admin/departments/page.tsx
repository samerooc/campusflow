import { createClient } from "@/lib/supabase/server";
import {
  createDepartmentAction,
  updateDepartmentStatusAction,
} from "@/lib/actions/departments";
import { Badge, Button, Card, Input, Label, Select } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";

export default async function AdminDepartmentsPage() {
  const supabase = await createClient();
  const [{ data: institutions }, { data: departments }] = await Promise.all([
    supabase.from("institutions").select("id, name").eq("is_active", true).order("name"),
    supabase.from("departments").select("*, institutions(name)").order("name"),
  ]);

  async function handleCreate(formData: FormData) {
    "use server";
    await createDepartmentAction({
      institution_id: String(formData.get("institution_id") ?? ""),
      name: String(formData.get("name") ?? ""),
      code: String(formData.get("code") ?? ""),
      head_name: String(formData.get("head_name") ?? "") || null,
      contact_email: String(formData.get("contact_email") ?? "") || null,
    });
  }

  async function handleStatus(formData: FormData) {
    "use server";
    await updateDepartmentStatusAction(
      String(formData.get("id") ?? ""),
      String(formData.get("institution_id") ?? ""),
      String(formData.get("status") ?? "active") as "active" | "inactive" | "archived"
    );
  }

  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Department Management</h1>
        <p className="text-xs text-slate-500">
          Dynamically create, activate, deactivate, and archive departments.
        </p>
      </div>

      <Card className="p-5">
        <form action={handleCreate} className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label>Institution *</Label>
            <Select name="institution_id" required>
              {(institutions ?? []).map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Department Name *</Label>
            <Input name="name" required placeholder="e.g. Computer Science" />
          </div>
          <div>
            <Label>Code *</Label>
            <Input name="code" required placeholder="e.g. CSE" />
          </div>
          <div>
            <Label>Department Head</Label>
            <Input name="head_name" />
          </div>
          <div className="sm:col-span-2">
            <Button type="submit">Add Department</Button>
          </div>
        </form>
      </Card>

      <Card className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
            <tr>
              <th className="px-4 py-3">Code</th>
              <th className="px-4 py-3">Department</th>
              <th className="px-4 py-3">Institution</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {(departments ?? []).length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                  No departments configured yet.
                </td>
              </tr>
            ) : (
              (departments ?? []).map((d) => {
                const inst = d.institutions as unknown as { name: string } | null;
                return (
                  <tr key={d.id}>
                    <td className="px-4 py-3 font-mono text-xs font-semibold">{d.code}</td>
                    <td className="px-4 py-3 font-medium">{d.name}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{inst?.name}</td>
                    <td className="px-4 py-3">
                      <Badge tone={d.status === "active" ? "success" : "neutral"}>
                        {d.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <form action={handleStatus} className="inline-flex gap-1.5">
                        <input type="hidden" name="id" value={d.id} />
                        <input type="hidden" name="institution_id" value={d.institution_id} />
                        {d.status !== "active" ? (
                          <Button type="submit" name="status" value="active" size="sm" variant="outline">
                            Activate
                          </Button>
                        ) : (
                          <Button type="submit" name="status" value="archived" size="sm" variant="ghost">
                            Archive
                          </Button>
                        )}
                      </form>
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