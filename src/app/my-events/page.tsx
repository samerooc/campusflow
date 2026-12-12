import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext } from "@/lib/auth/permissions";
import { cancelOwnRegistrationAction } from "@/lib/actions/registrations";
import { formatDateTime } from "@/lib/utils";
import { PublicHeader } from "@/components/layout/public-header";
import { EmptyState } from "@/components/layout/empty-state";
import { Badge, Button, Card } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";

export default async function MyEventsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const ctx = await getAuthContext();
  if (!ctx) redirect("/auth/login?redirectTo=/my-events");

  const { status } = await searchParams;
  const supabase = await createClient();

  let query = supabase
    .from("registrations")
    .select("id, registration_code, status, submitted_at, events!inner(id, title, slug, start_at, allow_cancellation, status)")
    .eq("participant_id", ctx.userId)
    .order("submitted_at", { ascending: false });

  if (status && status !== "all") {
    query = query.eq("status", status);
  }

  const { data: regs } = await query;

  async function handleCancel(formData: FormData) {
    "use server";
    const regId = String(formData.get("registrationId") ?? "");
    if (regId) await cancelOwnRegistrationAction(regId);
  }

  const statuses = ["all", "approved", "pending", "waitlisted", "rejected", "cancelled"];

  return (
    <div className="min-h-screen bg-slate-50">
      <PublicHeader />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">My Registrations</h1>
            <p className="text-sm text-slate-600">
              Track registration status and access your verified QR entry passes.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {statuses.map((s) => (
              <Link key={s} href={`/my-events?status=${s}`}>
                <Button
                  variant={(status || "all") === s ? "secondary" : "outline"}
                  size="sm"
                  className="capitalize"
                >
                  {s}
                </Button>
              </Link>
            ))}
          </div>
        </div>

        {!regs || regs.length === 0 ? (
          <EmptyState
            title="No registrations found"
            description="No registrations match the selected filter."
            action={
              <Link href="/events">
                <Button variant="primary" size="sm">
                  Discover Events
                </Button>
              </Link>
            }
          />
        ) : (
          <div className="space-y-3">
            {regs.map((r) => {
              const ev = r.events as unknown as {
                title: string;
                slug: string;
                start_at: string;
                allow_cancellation: boolean;
                status: string;
              };
              return (
                <Card key={r.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/events/${ev.slug}`}
                        className="text-base font-semibold text-slate-900 hover:underline"
                      >
                        {ev.title}
                      </Link>
                      <Badge
                        tone={
                          r.status === "approved"
                            ? "success"
                            : r.status === "rejected"
                            ? "danger"
                            : r.status === "waitlisted"
                            ? "warning"
                            : "neutral"
                        }
                      >
                        {r.status}
                      </Badge>
                    </div>
                    <div className="text-xs text-slate-500">
                      Code: <span className="font-mono font-medium">{r.registration_code}</span> &middot;{" "}
                      Event Date: {formatDateTime(ev.start_at)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link href={`/my-events/${r.id}/pass`}>
                      <Button variant="primary" size="sm">
                        Details &amp; QR Pass
                      </Button>
                    </Link>
                    {ev.allow_cancellation && r.status !== "cancelled" && r.status !== "rejected" ? (
                      <form action={handleCancel}>
                        <input type="hidden" name="registrationId" value={r.id} />
                        <Button type="submit" variant="outline" size="sm">
                          Cancel
                        </Button>
                      </form>
                    ) : null}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}