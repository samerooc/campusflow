"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  canManageEvent,
  getAuthContext,
  hasInstitutionRole,
} from "@/lib/auth/permissions";
import {
  canTransitionEventStatus,
  eventSchema,
  eventSessionSchema,
} from "@/lib/validation/event";
import type { EventStatus, RegistrationField } from "@/types/database";
import type { ActionResult } from "./institutions";

export async function createEventAction(
  input: unknown
): Promise<ActionResult<{ id: string; slug: string }>> {
  const ctx = await getAuthContext();
  if (!ctx) return { success: false, error: "Unauthorized." };

  const parsed = eventSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid event data." };
  }

  if (
    !hasInstitutionRole(ctx, parsed.data.institution_id, [
      "institution_admin",
      "event_admin",
      "event_coordinator",
    ])
  ) {
    return { success: false, error: "Forbidden: You do not have permission to create events in this institution." };
  }

  const supabase = await createClient();
  const { data: ev, error } = await supabase
    .from("events")
    .insert({
      ...parsed.data,
      department_id: parsed.data.department_id || null,
      academic_session_id: parsed.data.academic_session_id || null,
      category_id: parsed.data.category_id || null,
      cover_image_url: parsed.data.cover_image_url || null,
      contact_email: parsed.data.contact_email || null,
      meeting_url: parsed.data.meeting_url || null,
      registration_open_at: parsed.data.registration_open_at || null,
      registration_close_at: parsed.data.registration_close_at || null,
      created_by: ctx.userId,
      status: "draft",
    })
    .select("id, slug")
    .single();

  if (error || !ev) {
    return { success: false, error: error?.message ?? "Failed to create event." };
  }

  // Assign creator as event_admin staff on this event
  await supabase.from("event_staff").insert({
    event_id: ev.id,
    user_id: ctx.userId,
    role_key: "event_admin",
    assigned_by: ctx.userId,
  });

  // Initialize empty registration form for the event
  await supabase.from("registration_forms").insert({
    event_id: ev.id,
    consent_statement:
      "I confirm that all information provided is accurate and I agree to abide by the event rules.",
    confirmation_message: "Your registration has been recorded.",
  });

  await supabase.from("audit_logs").insert({
    actor_id: ctx.userId,
    actor_email: ctx.email,
    institution_id: parsed.data.institution_id,
    event_id: ev.id,
    action: "event.created",
    entity_type: "event",
    entity_id: ev.id,
    metadata: { title: parsed.data.title },
  });

  revalidatePath("/organizer/events");
  return { success: true, data: { id: ev.id, slug: ev.slug } };
}

export async function updateEventAction(
  eventId: string,
  input: unknown
): Promise<ActionResult> {
  const ctx = await getAuthContext();
  if (!ctx) return { success: false, error: "Unauthorized." };

  const parsed = eventSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid event data." };
  }

  if (!canManageEvent(ctx, eventId, parsed.data.institution_id)) {
    return { success: false, error: "Forbidden." };
  }

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("events")
    .select("start_at, end_at, venue_name, title")
    .eq("id", eventId)
    .single();

  const { error } = await supabase
    .from("events")
    .update({
      ...parsed.data,
      department_id: parsed.data.department_id || null,
      academic_session_id: parsed.data.academic_session_id || null,
      category_id: parsed.data.category_id || null,
      cover_image_url: parsed.data.cover_image_url || null,
      contact_email: parsed.data.contact_email || null,
      meeting_url: parsed.data.meeting_url || null,
      registration_open_at: parsed.data.registration_open_at || null,
      registration_close_at: parsed.data.registration_close_at || null,
    })
    .eq("id", eventId);

  if (error) return { success: false, error: error.message };

  // If dates or venue changed after registrations exist, notify registered participants
  const scheduleChanged =
    existing &&
    (existing.start_at !== parsed.data.start_at ||
      existing.end_at !== parsed.data.end_at ||
      existing.venue_name !== parsed.data.venue_name);

  if (scheduleChanged) {
    const { data: regs } = await supabase
      .from("registrations")
      .select("participant_id")
      .eq("event_id", eventId)
      .in("status", ["approved", "pending", "waitlisted"])
      .not("participant_id", "is", null);

    if (regs && regs.length > 0) {
      const notifications = regs.map((r) => ({
        user_id: r.participant_id as string,
        event_id: eventId,
        type: "schedule_updated",
        title: `Schedule/Venue Updated: ${parsed.data.title}`,
        message: "The organizer updated the event schedule or venue. Please review the latest details.",
        action_url: `/events/${parsed.data.slug}`,
      }));
      await supabase.from("notifications").insert(notifications);
    }
  }

  revalidatePath(`/organizer/events/${eventId}`);
  revalidatePath("/events");
  return { success: true };
}

export async function transitionEventStatusAction(
  eventId: string,
  newStatus: EventStatus
): Promise<ActionResult> {
  const ctx = await getAuthContext();
  if (!ctx) return { success: false, error: "Unauthorized." };

  const supabase = await createClient();
  const { data: ev } = await supabase
    .from("events")
    .select("institution_id, status, title")
    .eq("id", eventId)
    .single();

  if (!ev) return { success: false, error: "Event not found." };
  if (!canManageEvent(ctx, eventId, ev.institution_id)) {
    return { success: false, error: "Forbidden." };
  }
  if (!canTransitionEventStatus(ev.status as EventStatus, newStatus)) {
    return {
      success: false,
      error: `Invalid status transition from '${ev.status}' to '${newStatus}'.`,
    };
  }

  const { error } = await supabase.rpc("transition_event_status", {
    p_event_id: eventId,
    p_new_status: newStatus,
  });

  if (error) return { success: false, error: error.message };

  if (newStatus === "cancelled") {
    const { data: regs } = await supabase
      .from("registrations")
      .select("participant_id")
      .eq("event_id", eventId)
      .in("status", ["approved", "pending", "waitlisted"])
      .not("participant_id", "is", null);

    if (regs && regs.length > 0) {
      await supabase.from("notifications").insert(
        regs.map((r) => ({
          user_id: r.participant_id as string,
          event_id: eventId,
          type: "event_cancelled",
          title: `Event Cancelled: ${ev.title}`,
          message: "This event has been cancelled by the organizer.",
          action_url: "/my-events",
        }))
      );
    }
  }

  revalidatePath(`/organizer/events/${eventId}`);
  revalidatePath("/organizer/events");
  revalidatePath("/events");
  return { success: true };
}

export async function saveRegistrationFormAction(
  eventId: string,
  payload: {
    consent_statement: string;
    confirmation_message: string;
    fields: Array<Omit<RegistrationField, "id" | "form_id">>;
  }
): Promise<ActionResult> {
  const ctx = await getAuthContext();
  if (!ctx) return { success: false, error: "Unauthorized." };

  const supabase = await createClient();
  const { data: ev } = await supabase
    .from("events")
    .select("institution_id")
    .eq("id", eventId)
    .single();

  if (!ev || !canManageEvent(ctx, eventId, ev.institution_id)) {
    return { success: false, error: "Forbidden." };
  }

  const { data: form, error: formErr } = await supabase
    .from("registration_forms")
    .upsert(
      {
        event_id: eventId,
        consent_statement: payload.consent_statement,
        confirmation_message: payload.confirmation_message,
      },
      { onConflict: "event_id" }
    )
    .select("id")
    .single();

  if (formErr || !form) {
    return { success: false, error: formErr?.message ?? "Failed to save form." };
  }

  // Replace fields cleanly in order
  await supabase.from("registration_fields").delete().eq("form_id", form.id);

  if (payload.fields.length > 0) {
    const rows = payload.fields.map((f, idx) => ({
      form_id: form.id,
      field_key: f.field_key,
      label: f.label,
      field_type: f.field_type,
      placeholder: f.placeholder ?? null,
      help_text: f.help_text ?? null,
      is_required: Boolean(f.is_required),
      is_team_field: Boolean(f.is_team_field),
      options: f.options ?? [],
      validation_rules: f.validation_rules ?? {},
      conditional_rule: f.conditional_rule ?? null,
      sort_order: idx,
    }));

    const { error: fieldsErr } = await supabase.from("registration_fields").insert(rows);
    if (fieldsErr) return { success: false, error: fieldsErr.message };
  }

  revalidatePath(`/organizer/events/${eventId}`);
  return { success: true };
}

export async function addEventSessionAction(
  eventId: string,
  input: unknown
): Promise<ActionResult> {
  const ctx = await getAuthContext();
  if (!ctx) return { success: false, error: "Unauthorized." };

  const parsed = eventSessionSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid session." };
  }

  const supabase = await createClient();
  const { data: ev } = await supabase
    .from("events")
    .select("institution_id")
    .eq("id", eventId)
    .single();

  if (!ev || !canManageEvent(ctx, eventId, ev.institution_id)) {
    return { success: false, error: "Forbidden." };
  }

  const { error } = await supabase.from("event_sessions").insert({
    event_id: eventId,
    ...parsed.data,
  });

  if (error) return { success: false, error: error.message };

  revalidatePath(`/organizer/events/${eventId}`);
  return { success: true };
}

export async function deleteEventSessionAction(
  eventId: string,
  sessionId: string
): Promise<ActionResult> {
  const ctx = await getAuthContext();
  if (!ctx) return { success: false, error: "Unauthorized." };

  const supabase = await createClient();
  const { data: ev } = await supabase
    .from("events")
    .select("institution_id")
    .eq("id", eventId)
    .single();

  if (!ev || !canManageEvent(ctx, eventId, ev.institution_id)) {
    return { success: false, error: "Forbidden." };
  }

  const { error } = await supabase
    .from("event_sessions")
    .delete()
    .eq("id", sessionId)
    .eq("event_id", eventId);

  if (error) return { success: false, error: error.message };
  revalidatePath(`/organizer/events/${eventId}`);
  return { success: true };
}

export async function assignEventStaffAction(
  eventId: string,
  userEmail: string,
  roleKey: "event_admin" | "event_coordinator" | "registration_manager" | "check_in_staff"
): Promise<ActionResult> {
  const ctx = await getAuthContext();
  if (!ctx) return { success: false, error: "Unauthorized." };

  const supabase = await createClient();
  const { data: ev } = await supabase
    .from("events")
    .select("institution_id")
    .eq("id", eventId)
    .single();

  if (!ev || !canManageEvent(ctx, eventId, ev.institution_id, ["event_admin"])) {
    return { success: false, error: "Forbidden: Event Admin required." };
  }

  const { data: targetUser } = await supabase
    .from("profiles")
    .select("id")
    .ilike("email", userEmail.trim())
    .maybeSingle();

  if (!targetUser) {
    return { success: false, error: "No user account found with that email." };
  }

  const { error } = await supabase.from("event_staff").upsert(
    {
      event_id: eventId,
      user_id: targetUser.id,
      role_key: roleKey,
      assigned_by: ctx.userId,
    },
    { onConflict: "event_id,user_id" }
  );

  if (error) return { success: false, error: error.message };

  revalidatePath(`/organizer/events/${eventId}`);
  return { success: true };
}