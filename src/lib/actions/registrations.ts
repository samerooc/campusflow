"use server";

import crypto from "crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { canManageEvent, getAuthContext } from "@/lib/auth/permissions";
import { buildDynamicRegistrationSchema } from "@/lib/validation/registration";
import type { RegistrationField, RegistrationStatus } from "@/types/database";
import type { ActionResult } from "./institutions";

export async function submitRegistrationAction(
  eventId: string,
  payload: {
    answers: Record<string, unknown>;
    consent_accepted: boolean;
    team_id?: string | null;
  }
): Promise<ActionResult<{ registration_id: string; registration_code: string; status: RegistrationStatus }>> {
  const ctx = await getAuthContext();
  if (!ctx) return { success: false, error: "Please sign in to register." };

  const supabase = await createClient();

  // Fetch form & fields from DB for server-side validation
  const { data: form } = await supabase
    .from("registration_forms")
    .select("id, consent_statement")
    .eq("event_id", eventId)
    .maybeSingle();

  let fields: RegistrationField[] = [];
  if (form) {
    const { data: fData } = await supabase
      .from("registration_fields")
      .select("*")
      .eq("form_id", form.id)
      .order("sort_order", { ascending: true });
    fields = (fData ?? []) as RegistrationField[];
  }

  const requireConsent = Boolean(form?.consent_statement);
  const schema = buildDynamicRegistrationSchema(fields, requireConsent);
  const parsed = schema.safeParse(payload);

  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Please complete all required registration fields.",
    };
  }

  const structuredAnswers = fields.map((f) => {
    const raw = parsed.data.answers[f.field_key];
    return {
      field_id: f.id,
      field_key: f.field_key,
      field_label_snapshot: f.label,
      value_text:
        raw === undefined || raw === null
          ? null
          : Array.isArray(raw)
          ? raw.join(", ")
          : String(raw),
      value_json: raw ?? null,
      file_path: f.field_type === "file" && typeof raw === "string" ? raw : null,
    };
  });

  const qrNonce = crypto.randomBytes(16).toString("hex");

  const { data, error } = await supabase.rpc("register_for_event", {
    p_event_id: eventId,
    p_participant_id: ctx.userId,
    p_team_id: parsed.data.team_id ?? null,
    p_consent_accepted: Boolean(parsed.data.consent_accepted),
    p_answers: structuredAnswers,
    p_qr_nonce: qrNonce,
  });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/my-events");
  revalidatePath("/dashboard");
  revalidatePath("/organizer/registrations");
  return {
    success: true,
    data: data as {
      registration_id: string;
      registration_code: string;
      status: RegistrationStatus;
    },
  };
}

export async function cancelOwnRegistrationAction(
  registrationId: string,
  reason?: string
): Promise<ActionResult> {
  const ctx = await getAuthContext();
  if (!ctx) return { success: false, error: "Unauthorized." };

  const supabase = await createClient();
  const { data: reg } = await supabase
    .from("registrations")
    .select("id, event_id, participant_id, status, events!inner(allow_cancellation, cancellation_deadline_at, title)")
    .eq("id", registrationId)
    .single();

  if (!reg || reg.participant_id !== ctx.userId) {
    return { success: false, error: "Registration not found." };
  }

  const ev = reg.events as unknown as {
    allow_cancellation: boolean;
    cancellation_deadline_at: string | null;
    title: string;
  };

  if (!ev.allow_cancellation) {
    return { success: false, error: "Cancellation is not permitted by this event's policy." };
  }

  if (
    ev.cancellation_deadline_at &&
    new Date() > new Date(ev.cancellation_deadline_at)
  ) {
    return { success: false, error: "The cancellation deadline has passed." };
  }

  const { error } = await supabase
    .from("registrations")
    .update({
      status: "cancelled",
      cancelled_at: new Date().toISOString(),
      cancellation_reason: reason?.trim() || "Cancelled by participant",
    })
    .eq("id", registrationId)
    .eq("participant_id", ctx.userId);

  if (error) return { success: false, error: error.message };

  revalidatePath("/my-events");
  revalidatePath("/dashboard");
  revalidatePath("/organizer/registrations");
  return { success: true };
}

export async function reviewRegistrationAction(
  registrationId: string,
  decision: "approved" | "rejected" | "waitlisted",
  options?: { internalNotes?: string; rejectionReason?: string }
): Promise<ActionResult> {
  const ctx = await getAuthContext();
  if (!ctx) return { success: false, error: "Unauthorized." };

  const supabase = await createClient();
  const { data: reg } = await supabase
    .from("registrations")
    .select("id, event_id, participant_id, registration_code, status, events!inner(institution_id, title, max_capacity, status)")
    .eq("id", registrationId)
    .single();

  if (!reg) return { success: false, error: "Registration not found." };

  const ev = reg.events as unknown as {
    institution_id: string;
    title: string;
    max_capacity: number | null;
    status: string;
  };

  if (
    !canManageEvent(ctx, reg.event_id, ev.institution_id, [
      "event_admin",
      "event_coordinator",
      "registration_manager",
    ])
  ) {
    return { success: false, error: "Forbidden: You cannot manage registrations for this event." };
  }

  if (decision === "approved" && ["closed", "completed", "cancelled", "archived"].includes(ev.status)) {
    return { success: false, error: `Cannot approve registration when event is ${ev.status}.` };
  }

  if (decision === "approved" && ev.max_capacity !== null && reg.status !== "approved") {
    const { count } = await supabase
      .from("registrations")
      .select("id", { count: "exact", head: true })
      .eq("event_id", reg.event_id)
      .eq("status", "approved");

    if ((count ?? 0) >= ev.max_capacity) {
      return { success: false, error: "Event has reached maximum approved capacity." };
    }
  }

  const { error } = await supabase
    .from("registrations")
    .update({
      status: decision,
      internal_notes: options?.internalNotes ?? undefined,
      rejection_reason: decision === "rejected" ? options?.rejectionReason ?? null : null,
      reviewed_by: ctx.userId,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", registrationId);

  if (error) return { success: false, error: error.message };

  if (reg.participant_id) {
    const notifType =
      decision === "approved"
        ? "registration_approved"
        : decision === "rejected"
        ? "registration_rejected"
        : "waitlist_moved";

    await supabase.from("notifications").insert({
      user_id: reg.participant_id,
      event_id: reg.event_id,
      type: notifType,
      title: `Registration ${decision.charAt(0).toUpperCase() + decision.slice(1)}: ${ev.title}`,
      message:
        decision === "approved"
          ? `Your registration (${reg.registration_code}) has been approved. Your QR pass is ready.`
          : decision === "rejected"
          ? `Your registration (${reg.registration_code}) was not approved.${options?.rejectionReason ? ` Reason: ${options.rejectionReason}` : ""}`
          : `Your registration (${reg.registration_code}) has been moved to the waitlist.`,
      action_url: `/my-events/${reg.id}/pass`,
    });
  }

  await supabase.from("audit_logs").insert({
    actor_id: ctx.userId,
    actor_email: ctx.email,
    institution_id: ev.institution_id,
    event_id: reg.event_id,
    action: `registration.${decision}`,
    entity_type: "registration",
    entity_id: registrationId,
    metadata: { registration_code: reg.registration_code },
  });

  revalidatePath("/organizer/registrations");
  revalidatePath("/my-events");
  return { success: true };
}

export async function updateRegistrationNotesAction(
  registrationId: string,
  internalNotes: string
): Promise<ActionResult> {
  const ctx = await getAuthContext();
  if (!ctx) return { success: false, error: "Unauthorized." };

  const supabase = await createClient();
  const { data: reg } = await supabase
    .from("registrations")
    .select("event_id, events!inner(institution_id)")
    .eq("id", registrationId)
    .single();

  if (!reg) return { success: false, error: "Not found." };
  const ev = reg.events as unknown as { institution_id: string };
  if (
    !canManageEvent(ctx, reg.event_id, ev.institution_id, [
      "event_admin",
      "event_coordinator",
      "registration_manager",
    ])
  ) {
    return { success: false, error: "Forbidden." };
  }

  const { error } = await supabase
    .from("registrations")
    .update({ internal_notes: internalNotes })
    .eq("id", registrationId);

  if (error) return { success: false, error: error.message };
  revalidatePath("/organizer/registrations");
  return { success: true };
}