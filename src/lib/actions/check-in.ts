"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { canManageEvent, getAuthContext } from "@/lib/auth/permissions";
import type { ActionResult } from "./institutions";

export async function manualCheckInAction(
  eventId: string,
  registrationCode: string,
  sessionId?: string | null
): Promise<ActionResult<{ participant_name: string; registration_code: string }>> {
  const ctx = await getAuthContext();
  if (!ctx) return { success: false, error: "Unauthorized." };

  const supabase = await createClient();
  const { data: ev } = await supabase
    .from("events")
    .select("institution_id")
    .eq("id", eventId)
    .single();

  if (
    !ev ||
    !canManageEvent(ctx, eventId, ev.institution_id, [
      "event_admin",
      "event_coordinator",
      "check_in_staff",
    ])
  ) {
    return { success: false, error: "Forbidden: Check-in staff access required for this event." };
  }

  const { data: reg } = await supabase
    .from("registrations")
    .select("id")
    .eq("event_id", eventId)
    .eq("registration_code", registrationCode.trim().toUpperCase())
    .maybeSingle();

  if (!reg) {
    return { success: false, error: "No registration found with that code for this event." };
  }

  const { data, error } = await supabase.rpc("record_check_in", {
    p_registration_id: reg.id,
    p_staff_id: ctx.userId,
    p_session_id: sessionId || null,
    p_method: "manual",
  });

  if (error) return { success: false, error: error.message };

  revalidatePath("/organizer/check-in");
  revalidatePath("/organizer/analytics");
  return {
    success: true,
    data: data as { participant_name: string; registration_code: string },
  };
}