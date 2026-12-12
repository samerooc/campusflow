import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext } from "@/lib/auth/permissions";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/lib/actions/announcements";
import { formatDateTime } from "@/lib/utils";
import { PublicHeader } from "@/components/layout/public-header";
import { EmptyState } from "@/components/layout/empty-state";
import { Badge, Button, Card } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const ctx = await getAuthContext();
  if (!ctx) redirect("/auth/login?redirectTo=/notifications");

  const supabase = await createClient();
  const { data: notifications } = await supabase
    .from("notifications")
    .select("*")
    .eq("user_id", ctx.userId)
    .order("created_at", { ascending: false })
    .limit(50);

  async function handleMarkRead(formData: FormData) {
    "use server";
    const id = String(formData.get("id") ?? "");
    if (id) await markNotificationReadAction(id);
  }

  async function handleMarkAll() {
    "use server";
    await markAllNotificationsReadAction();
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <PublicHeader />
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">Notifications</h1>
            <p className="text-sm text-slate-600">
              Updates on your registrations, schedules, teams, and organizer announcements.
            </p>
          </div>
          {notifications && notifications.some((n) => !n.is_read) ? (
            <form action={handleMarkAll}>
              <Button type="submit" variant="outline" size="sm">
                Mark all as read
              </Button>
            </form>
          ) : null}
        </div>

        {!notifications || notifications.length === 0 ? (
          <EmptyState
            title="No notifications"
            description="You have no notifications yet. Updates on registrations and events will appear here."
          />
        ) : (
          <Card className="divide-y divide-slate-200">
            {notifications.map((n) => (
              <div
                key={n.id}
                className={`flex flex-wrap items-start justify-between gap-4 p-4 ${
                  n.is_read ? "bg-white" : "bg-slate-50/80"
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">{n.title}</span>
                    {!n.is_read ? <Badge tone="info">Unread</Badge> : null}
                  </div>
                  <p className="text-xs text-slate-600">{n.message}</p>
                  <div className="text-[11px] text-slate-400">
                    {formatDateTime(n.created_at)}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {n.action_url ? (
                    <Link href={n.action_url}>
                      <Button variant="outline" size="sm">
                        Open
                      </Button>
                    </Link>
                  ) : null}
                  {!n.is_read ? (
                    <form action={handleMarkRead}>
                      <input type="hidden" name="id" value={n.id} />
                      <Button type="submit" variant="ghost" size="sm">
                        Mark read
                      </Button>
                    </form>
                  ) : null}
                </div>
              </div>
            ))}
          </Card>
        )}
      </main>
    </div>
  );
}