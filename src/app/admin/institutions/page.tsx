import { createClient } from "@/lib/supabase/server";
import { getAuthContext, isSuperAdmin } from "@/lib/auth/permissions";
import {
  createAcademicSessionAction,
  createInstitutionAction,
  updateInstitutionSettingsAction,
} from "@/lib/actions/institutions";
import { slugify } from "@/lib/utils";
import { Badge, Button, Card, Input, Label, Textarea } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";

export default async function AdminInstitutionsPage() {
  const ctx = await getAuthContext();
  const superAdmin = ctx ? isSuperAdmin(ctx) : false;

  const supabase = await createClient();
  const [{ data: institutions }, { data: settings }, { data: sessions }] = await Promise.all([
    supabase.from("institutions").select("*").is("deleted_at", null).order("created_at", { ascending: false }),
    supabase.from("institution_settings").select("*"),
    supabase.from("academic_sessions").select("*").order("start_date", { ascending: false }),
  ]);

  async function handleCreateInst(formData: FormData) {
    "use server";
    const name = String(formData.get("name") ?? "");
    const rawSlug = String(formData.get("slug") ?? "");
    await createInstitutionAction({
      name,
      slug: slugify(rawSlug || name),
      short_name: String(formData.get("short_name") ?? "") || null,
      city: String(formData.get("city") ?? "") || null,
      country: String(formData.get("country") ?? "") || null,
      contact_email: String(formData.get("contact_email") ?? "") || null,
      website_url: String(formData.get("website_url") ?? "") || null,
    });
  }

  async function handleSaveSettings(formData: FormData) {
    "use server";
    const instId = String(formData.get("institution_id") ?? "");
    await updateInstitutionSettingsAction(instId, {
      brand_accent_color: String(formData.get("brand_accent_color") ?? "#1d4ed8"),
      timezone: String(formData.get("timezone") ?? "UTC"),
      date_format: "MMM d, yyyy",
      time_format: "HH:mm",
      allow_public_registration: formData.get("allow_public_registration") === "on",
      require_email_verification: formData.get("require_email_verification") === "on",
      default_approval_required: formData.get("default_approval_required") === "on",
      allow_external_participants: formData.get("allow_external_participants") === "on",
      custom_registration_policy: String(formData.get("custom_registration_policy") ?? "") || null,
      max_upload_size_mb: Number(formData.get("max_upload_size_mb") ?? 10),
    });
  }

  async function handleCreateSession(formData: FormData) {
    "use server";
    await createAcademicSessionAction({
      institution_id: String(formData.get("institution_id") ?? ""),
      name: String(formData.get("name") ?? ""),
      start_date: String(formData.get("start_date") ?? ""),
      end_date: String(formData.get("end_date") ?? ""),
      is_current: formData.get("is_current") === "on",
    });
  }

  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Institution Setup &amp; Policies</h1>
        <p className="text-xs text-slate-500">
          Configure institution profile, branding accent color, timezone, registration policies, and
          academic sessions.
        </p>
      </div>

      {superAdmin ? (
        <Card className="p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Create New Institution</h2>
          <form action={handleCreateInst} className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="name">Institution Name *</Label>
              <Input id="name" name="name" required placeholder="College or University Name" />
            </div>
            <div>
              <Label htmlFor="short_name">Short Name / Acronym</Label>
              <Input id="short_name" name="short_name" placeholder="e.g. NIT" />
            </div>
            <div>
              <Label htmlFor="slug">URL Slug (optional)</Label>
              <Input id="slug" name="slug" placeholder="auto-generated-from-name" />
            </div>
            <div>
              <Label htmlFor="contact_email">Contact Email</Label>
              <Input id="contact_email" name="contact_email" type="email" />
            </div>
            <div>
              <Label htmlFor="city">City</Label>
              <Input id="city" name="city" />
            </div>
            <div>
              <Label htmlFor="country">Country</Label>
              <Input id="country" name="country" />
            </div>
            <div className="sm:col-span-2">
              <Button type="submit">Create Institution</Button>
            </div>
          </form>
        </Card>
      ) : null}

      {(institutions ?? []).map((inst) => {
        const st = (settings ?? []).find((s) => s.institution_id === inst.id);
        const instSessions = (sessions ?? []).filter((s) => s.institution_id === inst.id);
        return (
          <Card key={inst.id} className="p-5 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">{inst.name}</h3>
                <p className="text-xs text-slate-500">
                  Slug: {inst.slug} {inst.city ? `· ${inst.city}` : ""}
                </p>
              </div>
              <Badge tone={inst.is_active ? "success" : "neutral"}>
                {inst.is_active ? "Active" : "Inactive"}
              </Badge>
            </div>

            <form action={handleSaveSettings} className="grid gap-3 sm:grid-cols-3 text-xs">
              <input type="hidden" name="institution_id" value={inst.id} />
              <div>
                <Label>Brand Accent Color</Label>
                <Input
                  name="brand_accent_color"
                  defaultValue={st?.brand_accent_color ?? "#1d4ed8"}
                />
              </div>
              <div>
                <Label>Timezone</Label>
                <Input name="timezone" defaultValue={st?.timezone ?? "UTC"} />
              </div>
              <div>
                <Label>Max Upload (MB)</Label>
                <Input
                  name="max_upload_size_mb"
                  type="number"
                  min={1}
                  max={50}
                  defaultValue={st?.max_upload_size_mb ?? 10}
                />
              </div>
              <div className="sm:col-span-3 flex flex-wrap gap-5 pt-1">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    name="allow_public_registration"
                    defaultChecked={st?.allow_public_registration ?? true}
                  />
                  Allow public registration
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    name="require_email_verification"
                    defaultChecked={st?.require_email_verification ?? true}
                  />
                  Require email verification
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    name="default_approval_required"
                    defaultChecked={st?.default_approval_required ?? false}
                  />
                  Default approval required
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    name="allow_external_participants"
                    defaultChecked={st?.allow_external_participants ?? true}
                  />
                  Allow external participants
                </label>
              </div>
              <div className="sm:col-span-3">
                <Label>Custom Registration Policy</Label>
                <Textarea
                  name="custom_registration_policy"
                  defaultValue={st?.custom_registration_policy ?? ""}
                />
              </div>
              <div className="sm:col-span-3">
                <Button type="submit" size="sm" variant="outline">
                  Save Settings
                </Button>
              </div>
            </form>

            <div className="border-t border-slate-200 pt-4 space-y-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Academic Sessions
              </h4>
              {instSessions.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {instSessions.map((ses) => (
                    <Badge key={ses.id} tone={ses.is_current ? "info" : "neutral"}>
                      {ses.name} {ses.is_current ? "(Current)" : ""}
                    </Badge>
                  ))}
                </div>
              ) : null}
              <form action={handleCreateSession} className="flex flex-wrap items-end gap-2">
                <input type="hidden" name="institution_id" value={inst.id} />
                <div>
                  <Label>Session Name</Label>
                  <Input name="name" required placeholder="2026-27" className="w-36" />
                </div>
                <div>
                  <Label>Start</Label>
                  <Input name="start_date" type="date" required />
                </div>
                <div>
                  <Label>End</Label>
                  <Input name="end_date" type="date" required />
                </div>
                <label className="flex items-center gap-1.5 pb-2 text-xs">
                  <input type="checkbox" name="is_current" />
                  Current
                </label>
                <Button type="submit" size="sm" variant="outline">
                  Add Session
                </Button>
              </form>
            </div>
          </Card>
        );
      })}
    </div>
  );
}