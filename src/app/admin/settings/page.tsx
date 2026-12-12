import { createClient } from "@/lib/supabase/server";
import { createEventCategoryAction } from "@/lib/actions/institutions";
import { slugify } from "@/lib/utils";
import { Badge, Button, Card, Input, Label, Select } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const supabase = await createClient();
  const [{ data: institutions }, { data: categories }] = await Promise.all([
    supabase.from("institutions").select("id, name").eq("is_active", true).order("name"),
    supabase.from("event_categories").select("*, institutions(name)").order("name"),
  ]);

  async function handleCreateCat(formData: FormData) {
    "use server";
    const name = String(formData.get("name") ?? "");
    await createEventCategoryAction({
      institution_id: String(formData.get("institution_id") ?? ""),
      name,
      slug: slugify(name),
      color_hex: String(formData.get("color_hex") ?? "#334155"),
    });
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">
          Platform Categories &amp; Integrations
        </h1>
        <p className="text-xs text-slate-500">
          Configure dynamic event categories and inspect external integration status.
        </p>
      </div>

      <Card className="p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900">Event Categories</h2>
        <form action={handleCreateCat} className="grid gap-3 sm:grid-cols-3">
          <div>
            <Label>Institution</Label>
            <Select name="institution_id" required>
              {(institutions ?? []).map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Category Name</Label>
            <Input name="name" required placeholder="e.g. Technical, Cultural, Sports" />
          </div>
          <div className="flex items-end">
            <Button type="submit">Add Category</Button>
          </div>
        </form>

        <div className="flex flex-wrap gap-2 pt-2">
          {(categories ?? []).length === 0 ? (
            <span className="text-xs text-slate-500">No categories configured yet.</span>
          ) : (
            (categories ?? []).map((c) => (
              <Badge key={c.id} tone="info">
                {c.name}
              </Badge>
            ))
          )}
        </div>
      </Card>

      <Card className="p-5 space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">External Integrations</h2>
        <div className="grid gap-3 sm:grid-cols-2 text-xs">
          <div className="rounded border border-slate-200 p-3 flex items-center justify-between">
            <span>Email Provider (SMTP / Resend)</span>
            <Badge tone="neutral">Optional · In-app active</Badge>
          </div>
          <div className="rounded border border-slate-200 p-3 flex items-center justify-between">
            <span>SMS Provider</span>
            <Badge tone="neutral">Not Configured</Badge>
          </div>
        </div>
      </Card>
    </div>
  );
}