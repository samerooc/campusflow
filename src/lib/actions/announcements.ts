"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { canManageEvent, getAuthContext } from "@/lib/auth/permissions";
import type { ActionResult } from "./institutions";

export async function createAnnouncementAction(input: {
  event_id: string;
  title: string;
  body: string;
  audience: "all_participants" | "registered" | "approved" | "waitlisted" | "staff";
}): Promise<ActionResult> {
  const ctx = await getAuthContext();
  if (!ctx) return { success: false, error: "Unauthorized." };

  if (!input.title.trim() || !input.body.trim()) {
    return { success: false, error: "Title and message body are required." };
  }

  const supabase = await createClient();
  const { data: ev } = await supabase
    .from("events")
    .select("institution_id, title, slug")
    .eq("id", input.event_id)
    .single();

  if (!ev || !canManageEvent(ctx, input.event_id, ev.institution_id)) {
    return { success: false, error: "Forbidden." };
  }

  // Check if external email/SMS integrations are configured (honest delivery status)
  const { data: integrations } = await supabase
    .from("integration_settings")
    .select("provider_type, is_enabled, is_configured")
    .eq("institution_id", ev.institution_id);

  const emailConfigured = integrations?.some(
    (i) => i.provider_type === "email" && i.is_enabled && i.is_configured
  );
  const smsConfigured = integrations?.some(
    (i) => i.provider_type === "sms" && i.is_enabled && i.is_configured
  );

  const { error } = await supabase.from("announcements").insert({
    institution_id: ev.institution_id,
    event_id: input.event_id,
    created_by: ctx.userId,
    title: input.title.trim(),
    body: input.body.trim(),
    audience: input.audience,
    delivery_channels: ["in_app"],
    email_delivery_status: emailConfigured ? "queued" : "not_configured",
    sms_delivery_status: smsConfigured ? "queued" : "not_configured",
  });

  if (error) return { success: false, error: error.message };

  // Fan-out in-app notifications to matching registrations
  let statusFilter = ["approved", "pending", "waitlisted"];
  if (input.audience === "approved") statusFilter = ["approved"];
  if (input.audience === "waitlisted") statusFilter = ["waitlisted"];

  const { data: regs } = await supabase
    .from("registrations")
    .select("participant_id")
    .eq("event_id", input.event_id)
    .in("status", statusFilter)
    .not("participant_id", "is", null);

  if (regs && regs.length > 0) {
    const uniqueUsers = Array.from(new Set(regs.map((r) => r.participant_id as string)));
    await supabase.from("notifications").insert(
      uniqueUsers.map((uid) => ({
        user_id: uid,
        event_id: input.event_id,
        type: "announcement",
        title: `${ev.title}: ${input.title.trim()}`,
        message: input.body.trim().slice(0, 240),
        action_url: `/events/${ev.slug}`,
      }))
    );
  }

  revalidatePath("/organizer/announcements");
  revalidatePath("/notifications");
  return { success: true };
}

export async function markNotificationReadAction(notificationId: string): Promise<ActionResult> {
  const ctx = await getAuthContext();
  if (!ctx) return { success: false, error: "Unauthorized." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq("id", notificationId)
    .eq("user_id", ctx.userId);

  if (error) return { success: false, error: error.message };
  revalidatePath("/notifications");
  return { success: true };
}

export async function markAllNotificationsReadAction(): Promise<ActionResult> {
  const ctx = await getAuthContext();
  if (!ctx) return { success: false, error: "Unauthorized." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq("user_id", ctx.userId)
    .eq("is_read", false);

  if (error) return { success: false, error: error.message };
  revalidatePath("/notifications");
  return { success: true };
}