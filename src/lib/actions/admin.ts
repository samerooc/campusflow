"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext, hasInstitutionRole, isSuperAdmin } from "@/lib/auth/permissions";
import type { RoleKey } from "@/types/database";
import type { ActionResult } from "./institutions";

export async function bootstrapSuperAdminAction(): Promise<ActionResult> {
  const ctx = await getAuthContext();
  if (!ctx) return { success: false, error: "Sign in first to bootstrap Super Admin." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("bootstrap_first_super_admin");
  if (error) return { success: false, error: error.message };

  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/setup");
  return { success: true };
}

export async function assignUserRoleAction(input: {
  email: string;
  role_key: RoleKey;
  institution_id: string | null;
  department_id?: string | null;
}): Promise<ActionResult> {
  const ctx = await getAuthContext();
  if (!ctx) return { success: false, error: "Unauthorized." };

  if (input.role_key === "super_admin" && !isSuperAdmin(ctx)) {
    return { success: false, error: "Only Super Admins can grant Super Admin access." };
  }

  if (
    input.institution_id &&
    !hasInstitutionRole(ctx, input.institution_id, ["institution_admin"])
  ) {
    return { success: false, error: "Forbidden: Institution Admin access required." };
  }

  const supabase = await createClient();
  const [{ data: targetUser }, { data: roleRow }] = await Promise.all([
    supabase.from("profiles").select("id").ilike("email", input.email.trim()).maybeSingle(),
    supabase.from("roles").select("id").eq("key", input.role_key).single(),
  ]);

  if (!targetUser) {
    return {
      success: false,
      error: "No registered user found with that email. Ask them to sign up first.",
    };
  }
  if (!roleRow) {
    return { success: false, error: "Role not found." };
  }

  const { error } = await supabase.from("memberships").upsert(
    {
      user_id: targetUser.id,
      role_id: roleRow.id,
      institution_id: input.institution_id,
      department_id: input.department_id ?? null,
      status: "active",
      invited_by: ctx.userId,
      invited_at: new Date().toISOString(),
      accepted_at: new Date().toISOString(),
    },
    { onConflict: "user_id,role_id,institution_id" }
  );

  if (error) return { success: false, error: error.message };

  await supabase.from("audit_logs").insert({
    actor_id: ctx.userId,
    actor_email: ctx.email,
    institution_id: input.institution_id,
    action: "membership.assigned",
    entity_type: "membership",
    entity_id: targetUser.id,
    metadata: { role_key: input.role_key, target_email: input.email },
  });

  revalidatePath("/admin/users");
  return { success: true };
}

export async function updateProfileAction(input: {
  full_name: string;
  phone?: string;
  student_or_employee_id?: string;
  bio?: string;
}): Promise<ActionResult> {
  const ctx = await getAuthContext();
  if (!ctx) return { success: false, error: "Unauthorized." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: input.full_name.trim(),
      phone: input.phone?.trim() || null,
      student_or_employee_id: input.student_or_employee_id?.trim() || null,
      bio: input.bio?.trim() || null,
    })
    .eq("id", ctx.userId);

  if (error) return { success: false, error: error.message };

  revalidatePath("/profile");
  revalidatePath("/dashboard");
  return { success: true };
}