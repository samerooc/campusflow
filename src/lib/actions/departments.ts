"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext, hasInstitutionRole } from "@/lib/auth/permissions";
import { departmentSchema } from "@/lib/validation/institution";
import type { ActionResult } from "./institutions";

export async function createDepartmentAction(input: unknown): Promise<ActionResult> {
  const ctx = await getAuthContext();
  if (!ctx) return { success: false, error: "Unauthorized." };

  const parsed = departmentSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid department." };
  }

  if (!hasInstitutionRole(ctx, parsed.data.institution_id, ["institution_admin"])) {
    return { success: false, error: "Forbidden: Institution Admin access required." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("departments").insert({
    ...parsed.data,
    contact_email: parsed.data.contact_email || null,
  });

  if (error) return { success: false, error: error.message };

  await supabase.from("audit_logs").insert({
    actor_id: ctx.userId,
    actor_email: ctx.email,
    institution_id: parsed.data.institution_id,
    action: "department.created",
    entity_type: "department",
    metadata: { name: parsed.data.name, code: parsed.data.code },
  });

  revalidatePath("/admin/departments");
  return { success: true };
}

export async function updateDepartmentStatusAction(
  departmentId: string,
  institutionId: string,
  status: "active" | "inactive" | "archived"
): Promise<ActionResult> {
  const ctx = await getAuthContext();
  if (!ctx || !hasInstitutionRole(ctx, institutionId, ["institution_admin"])) {
    return { success: false, error: "Forbidden." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("departments")
    .update({ status })
    .eq("id", departmentId)
    .eq("institution_id", institutionId);

  if (error) return { success: false, error: error.message };

  revalidatePath("/admin/departments");
  return { success: true };
}