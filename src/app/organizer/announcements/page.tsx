import { createClient } from "@/lib/supabase/server";
import { createAnnouncementAction } from "@/lib/actions/announcements";
import { formatDateTime } from "@/lib/utils";
import { Badge, Button, Card, Input, Label, Select, Textarea } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";

export default async function OrganizerAnnouncementsPage() {
  const supabase = await createClient();
  const [{ data: events }, { data: announcements }] = await Promise.all([
    supabase.from("events").select("id, title").is("deleted_at", null).order("start_at", { ascending: false }),
    supabase
      .from("announcements")
      .select("*, events(title)")
      .order("published_at", { ascending: false })
      .limit(30),
  ]);

  async function handleCreate(formData: FormData) {
    "use server";
    await createAnnouncementAction({
      event_id: String(formData.get("event_id") ?? ""),
      title: String(formData.get("title") ?? ""),
      body: String(formData.get("body") ?? ""),
      audience: String(formData.get("audience") ?? "registered") as
        | "all_participants"
        | "registered"
        | "approved"
        | "waitlisted"
        | "staff",
    });
  }

  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Announcements</h1>
        <p className="text-xs text-slate-500">
          Send in-app notifications to registered participants. External email/SMS status reflects
          actual provider configuration.
        </p>
      </div>

      <Card className="p-5">
        <form action={handleCreate} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="event_id">Event</Label>
              <Select id="event_id" name="event_id" required>
                <option value="">Select event...</option>
                {(events ?? []).map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="audience">Target Audience</Label>
              <Select id="audience" name="audience" defaultValue="registered">
                <option value="registered">All Active Registrants</option>
                <option value="approved">Approved Participants Only</option>
                <option value="waitlisted">Waitlisted Only</option>
              </Select>
            </div>
          </div>
          <div>
            <Label htmlFor="title">Announcement Title</Label>
            <Input id="title" name="title" required />
          </div>
          <div>
            <Label htmlFor="body">Message</Label>
            <Textarea id="body" name="body" required />
          </div>
          <Button type="submit">Publish Announcement</Button>
        </form>
      </Card>

      <Card className="divide-y divide-slate-200">
        {!announcements || announcements.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">No announcements published yet.</div>
        ) : (
          announcements.map((a) => {
            const ev = a.events as unknown as { title: string } | null;
            return (
              <div key={a.id} className="p-4 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-semibold text-slate-900">{a.title}</div>
                  <div className="flex items-center gap-1.5">
                    <Badge tone="info">In-App Sent</Badge>
                    <Badge tone="neutral">Email: {a.email_delivery_status}</Badge>
                  </div>
                </div>
                <p className="text-xs text-slate-600">{a.body}</p>
                <div className="text-[11px] text-slate-400">
                  {ev?.title ? `${ev.title} · ` : ""}
                  {formatDateTime(a.published_at)}
                </div>
              </div>
            );
          })
        )}
      </Card>
    </div>
  );
}