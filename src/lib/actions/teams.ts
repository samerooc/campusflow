"use server";

import crypto from "crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext } from "@/lib/auth/permissions";
import { createTeamSchema, inviteMemberSchema, joinTeamSchema } from "@/lib/validation/team";
import type { ActionResult } from "./institutions";

export async function createTeamAction(
  input: unknown
): Promise<ActionResult<{ id: string; invite_code: string }>> {
  const ctx = await getAuthContext();
  if (!ctx) return { success: false, error: "Unauthorized." };

  const parsed = createTeamSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid team." };
  }

  const supabase = await createClient();
  const inviteCode = "TM-" + crypto.randomBytes(4).toString("hex").toUpperCase();

  const { data: team, error } = await supabase
    .from("teams")
    .insert({
      event_id: parsed.data.event_id,
      name: parsed.data.name,
      leader_id: ctx.userId,
      invite_code: inviteCode,
      status: "forming",
    })
    .select("id, invite_code")
    .single();

  if (error || !team) {
    return { success: false, error: error?.message ?? "Failed to create team." };
  }

  await supabase.from("team_members").insert({
    team_id: team.id,
    user_id: ctx.userId,
    role: "leader",
    status: "active",
  });

  revalidatePath("/teams");
  return { success: true, data: team };
}

export async function inviteTeamMemberAction(input: unknown): Promise<ActionResult> {
  const ctx = await getAuthContext();
  if (!ctx) return { success: false, error: "Unauthorized." };

  const parsed = inviteMemberSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid invitation." };
  }

  const supabase = await createClient();
  const { data: team } = await supabase
    .from("teams")
    .select("id, event_id, name, leader_id")
    .eq("id", parsed.data.team_id)
    .single();

  if (!team || team.leader_id !== ctx.userId) {
    return { success: false, error: "Only the team leader can send invitations." };
  }

  const { data: invitee } = await supabase
    .from("profiles")
    .select("id")
    .ilike("email", parsed.data.invited_email)
    .maybeSingle();

  const { error } = await supabase.from("team_invitations").insert({
    team_id: team.id,
    invited_by: ctx.userId,
    invited_user_id: invitee?.id ?? null,
    invited_email: parsed.data.invited_email.toLowerCase(),
  });

  if (error) {
    return {
      success: false,
      error: error.code === "23505" ? "An active invitation already exists for this email." : error.message,
    };
  }

  if (invitee?.id) {
    await supabase.from("notifications").insert({
      user_id: invitee.id,
      event_id: team.event_id,
      type: "team_invitation",
      title: `Team Invitation: ${team.name}`,
      message: `You have been invited to join team "${team.name}".`,
      action_url: "/teams",
    });
  }

  revalidatePath("/teams");
  return { success: true };
}

export async function joinTeamByCodeAction(input: unknown): Promise<ActionResult> {
  const ctx = await getAuthContext();
  if (!ctx) return { success: false, error: "Unauthorized." };

  const parsed = joinTeamSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid code." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("join_team_by_code", {
    p_invite_code: parsed.data.invite_code,
    p_user_id: ctx.userId,
  });

  if (error) return { success: false, error: error.message };

  revalidatePath("/teams");
  return { success: true };
}

export async function respondTeamInvitationAction(
  invitationId: string,
  accept: boolean
): Promise<ActionResult> {
  const ctx = await getAuthContext();
  if (!ctx) return { success: false, error: "Unauthorized." };

  const supabase = await createClient();
  const { data: inv } = await supabase
    .from("team_invitations")
    .select("id, team_id, invited_email, invited_user_id, status, teams!inner(invite_code)")
    .eq("id", invitationId)
    .single();

  if (!inv || inv.status !== "pending") {
    return { success: false, error: "Invitation not found or already handled." };
  }

  if (
    inv.invited_user_id !== ctx.userId &&
    inv.invited_email.toLowerCase() !== ctx.email.toLowerCase()
  ) {
    return { success: false, error: "Forbidden." };
  }

  if (accept) {
    const teamObj = inv.teams as unknown as { invite_code: string };
    const { error: joinErr } = await supabase.rpc("join_team_by_code", {
      p_invite_code: teamObj.invite_code,
      p_user_id: ctx.userId,
    });
    if (joinErr) return { success: false, error: joinErr.message };
  }

  await supabase
    .from("team_invitations")
    .update({
      status: accept ? "accepted" : "rejected",
      responded_at: new Date().toISOString(),
    })
    .eq("id", invitationId);

  revalidatePath("/teams");
  return { success: true };
}