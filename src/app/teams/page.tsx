import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext } from "@/lib/auth/permissions";
import {
  createTeamAction,
  inviteTeamMemberAction,
  joinTeamByCodeAction,
  respondTeamInvitationAction,
} from "@/lib/actions/teams";
import { PublicHeader } from "@/components/layout/public-header";
import { Badge, Button, Card, Input, Label, Select } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";

export default async function TeamsPage() {
  const ctx = await getAuthContext();
  if (!ctx) redirect("/auth/login?redirectTo=/teams");

  const supabase = await createClient();
  const [{ data: teamEvents }, { data: myTeamsRaw }, { data: pendingInvites }] =
    await Promise.all([
      supabase
        .from("events")
        .select("id, title, min_team_size, max_team_size")
        .in("participation_mode", ["team", "both"])
        .in("status", ["published", "registration_open"])
        .is("deleted_at", null)
        .order("start_at", { ascending: true }),
      supabase
        .from("team_members")
        .select("role, teams!inner(id, name, invite_code, status, leader_id, events!inner(title, max_team_size))")
        .eq("user_id", ctx.userId)
        .eq("status", "active"),
      supabase
        .from("team_invitations")
        .select("id, status, teams!inner(name, events!inner(title))")
        .eq("status", "pending")
        .or(`invited_user_id.eq.${ctx.userId},invited_email.ilike.${ctx.email}`),
    ]);

  async function handleCreateTeam(formData: FormData) {
    "use server";
    await createTeamAction({
      event_id: String(formData.get("event_id") ?? ""),
      name: String(formData.get("name") ?? ""),
    });
  }

  async function handleJoinCode(formData: FormData) {
    "use server";
    await joinTeamByCodeAction({
      invite_code: String(formData.get("invite_code") ?? ""),
    });
  }

  async function handleInvite(formData: FormData) {
    "use server";
    await inviteTeamMemberAction({
      team_id: String(formData.get("team_id") ?? ""),
      invited_email: String(formData.get("invited_email") ?? ""),
    });
  }

  async function handleRespond(formData: FormData) {
    "use server";
    const id = String(formData.get("invitation_id") ?? "");
    const accept = formData.get("accept") === "true";
    await respondTeamInvitationAction(id, accept);
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <PublicHeader />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Team Management</h1>
          <p className="text-sm text-slate-600">
            Create a team for team-based events, invite members, or join via an invitation code.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <Card className="p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">Create a New Team</h2>
            <form action={handleCreateTeam} className="space-y-3">
              <div>
                <Label htmlFor="event_id">Select Event</Label>
                <Select id="event_id" name="event_id" required>
                  <option value="">Choose a team event...</option>
                  {(teamEvents ?? []).map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.title} ({ev.min_team_size}–{ev.max_team_size} members)
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="name">Team Name</Label>
                <Input id="name" name="name" required placeholder="Team name" />
              </div>
              <Button type="submit">Create Team</Button>
            </form>
          </Card>

          <Card className="p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">Join with Invitation Code</h2>
            <form action={handleJoinCode} className="space-y-3">
              <div>
                <Label htmlFor="invite_code">Team Invite Code</Label>
                <Input id="invite_code" name="invite_code" required placeholder="e.g. TM-A1B2C3D4" />
              </div>
              <Button type="submit" variant="secondary">
                Join Team
              </Button>
            </form>
          </Card>
        </div>

        {pendingInvites && pendingInvites.length > 0 ? (
          <Card className="p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">Pending Invitations</h2>
            <div className="divide-y divide-slate-200">
              {pendingInvites.map((inv) => {
                const t = inv.teams as unknown as { name: string; events: { title: string } };
                return (
                  <div key={inv.id} className="flex items-center justify-between py-2.5">
                    <div className="text-sm">
                      <strong>{t.name}</strong> &middot;{" "}
                      <span className="text-slate-500">{t.events.title}</span>
                    </div>
                    <div className="flex gap-2">
                      <form action={handleRespond}>
                        <input type="hidden" name="invitation_id" value={inv.id} />
                        <input type="hidden" name="accept" value="true" />
                        <Button type="submit" size="sm">
                          Accept
                        </Button>
                      </form>
                      <form action={handleRespond}>
                        <input type="hidden" name="invitation_id" value={inv.id} />
                        <input type="hidden" name="accept" value="false" />
                        <Button type="submit" variant="outline" size="sm">
                          Decline
                        </Button>
                      </form>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        ) : null}

        <Card className="p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">My Teams</h2>
          {!myTeamsRaw || myTeamsRaw.length === 0 ? (
            <p className="text-xs text-slate-500">You are not part of any teams yet.</p>
          ) : (
            <div className="divide-y divide-slate-200">
              {myTeamsRaw.map((row) => {
                const t = row.teams as unknown as {
                  id: string;
                  name: string;
                  invite_code: string;
                  status: string;
                  leader_id: string;
                  events: { title: string };
                };
                return (
                  <div key={t.id} className="py-4 first:pt-0 last:pb-0 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold text-slate-900">{t.name}</div>
                        <div className="text-xs text-slate-500">
                          {t.events.title} &middot; Invite Code:{" "}
                          <span className="font-mono font-semibold text-slate-800">
                            {t.invite_code}
                          </span>
                        </div>
                      </div>
                      <Badge tone="info">{row.role}</Badge>
                    </div>
                    {t.leader_id === ctx.userId ? (
                      <form action={handleInvite} className="flex max-w-md gap-2">
                        <input type="hidden" name="team_id" value={t.id} />
                        <Input
                          name="invited_email"
                          type="email"
                          required
                          placeholder="Invite member by email..."
                        />
                        <Button type="submit" variant="outline" size="sm">
                          Invite
                        </Button>
                      </form>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </main>
    </div>
  );
}