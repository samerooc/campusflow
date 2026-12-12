"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext, hasInstitutionRole, isSuperAdmin } from "@/lib/auth/permissions";
import {
  academicSessionSchema,
  eventCategorySchema,
  institutionSchema,
  institutionSettingsSchema,
} from "@/lib/validation/institution";

export interface ActionResult<T = null> {
  success: boolean;
  error?: string;
  data?: T;
}

export async function createInstitutionAction(
  input: unknown
): Promise<ActionResult<{ id: string }>> {
  const ctx = await getAuthContext();
  if (!ctx || !isSuperAdmin(ctx)) {
    return { success: false, error: "Forbidden: Super Admin access required." };
  }

  const parsed = institutionSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }

  const supabase = await createClient();
  const { data: inst, error } = await supabase
    .from("institutions")
    .insert({
      ...parsed.data,
      contact_email: parsed.data.contact_email || null,
      website_url: parsed.data.website_url || null,
    })
    .select("id")
    .single();

  if (error || !inst) {
    return { success: false, error: error?.message ?? "Failed to create institution." };
  }

  // Create default institution_settings row
  await supabase.from("institution_settings").insert({
    institution_id: inst.id,
  });

  await supabase.from("audit_logs").insert({
    actor_id: ctx.userId,
    actor_email: ctx.email,
    institution_id: inst.id,
    action: "institution.created",
    entity_type: "institution",
    entity_id: inst.id,
    metadata: { name: parsed.data.name, slug: parsed.data.slug },
  });

  revalidatePath("/admin/institutions");
  revalidatePath("/");
  return { success: true, data: { id: inst.id } };
}

export async function updateInstitutionAction(
  institutionId: string,
  input: unknown
): Promise<ActionResult> {
  const ctx = await getAuthContext();
  if (!ctx || !hasInstitutionRole(ctx, institutionId, ["institution_admin"])) {
    return { success: false, error: "Forbidden: Institution Admin access required." };
  }

  const parsed = institutionSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("institutions")
    .update({
      ...parsed.data,
      contact_email: parsed.data.contact_email || null,
      website_url: parsed.data.website_url || null,
    })
    .eq("id", institutionId);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/admin/institutions");
  revalidatePath("/");
  return { success: true };
}

export async function updateInstitutionSettingsAction(
  institutionId: string,
  input: unknown
): Promise<ActionResult> {
  const ctx = await getAuthContext();
  if (!ctx || !hasInstitutionRole(ctx, institutionId, ["institution_admin"])) {
    return { success: false, error: "Forbidden." };
  }

  const parsed = institutionSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid settings." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("institution_settings")
    .upsert({ institution_id: institutionId, ...parsed.data }, { onConflict: "institution_id" });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/admin/institutions");
  revalidatePath("/");
  return { success: true };
}

export async function createAcademicSessionAction(input: unknown): Promise<ActionResult> {
  const ctx = await getAuthContext();
  if (!ctx) return { success: false, error: "Unauthorized." };

  const parsed = academicSessionSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid session." };
  }

  if (!hasInstitutionRole(ctx, parsed.data.institution_id, ["institution_admin"])) {
    return { success: false, error: "Forbidden." };
  }

  const supabase = await createClient();
  if (parsed.data.is_current) {
    await supabase
      .from("academic_sessions")
      .update({ is_current: false })
      .eq("institution_id", parsed.data.institution_id);
  }

  const { error } = await supabase.from("academic_sessions").insert(parsed.data);
  if (error) return { success: false, error: error.message };

  revalidatePath("/admin/institutions");
  return { success: true };
}

export async function createEventCategoryAction(input: unknown): Promise<ActionResult> {
  const ctx = await getAuthContext();
  if (!ctx) return { success: false, error: "Unauthorized." };

  const parsed = eventCategorySchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid category." };
  }

  if (!hasInstitutionRole(ctx, parsed.data.institution_id, ["institution_admin", "event_admin"])) {
    return { success: false, error: "Forbidden." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("event_categories").insert(parsed.data);
  if (error) return { success: false, error: error.message };

  revalidatePath("/admin/settings");
  revalidatePath("/organizer/events/new");
  return { success: true };
}