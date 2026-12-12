import { z } from "zod";

export const institutionSchema = z.object({
  name: z.string().trim().min(2, "Institution name is required").max(160),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(100)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must be lowercase alphanumeric with hyphens"),
  short_name: z.string().trim().max(40).nullable().optional(),
  address: z.string().trim().max(300).nullable().optional(),
  city: z.string().trim().max(100).nullable().optional(),
  state: z.string().trim().max(100).nullable().optional(),
  country: z.string().trim().max(100).nullable().optional(),
  postal_code: z.string().trim().max(24).nullable().optional(),
  contact_email: z.string().email("Invalid email").nullable().optional().or(z.literal("")),
  contact_phone: z.string().trim().max(30).nullable().optional(),
  website_url: z.string().url("Invalid website URL").nullable().optional().or(z.literal("")),
});

export const institutionSettingsSchema = z.object({
  brand_accent_color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "Accent color must be a 6-digit hex code"),
  timezone: z.string().trim().min(2).max(80),
  date_format: z.string().trim().min(2).max(40),
  time_format: z.string().trim().min(2).max(40),
  allow_public_registration: z.boolean(),
  require_email_verification: z.boolean(),
  default_approval_required: z.boolean(),
  allow_external_participants: z.boolean(),
  custom_registration_policy: z.string().trim().max(2000).nullable().optional(),
  max_upload_size_mb: z.coerce.number().int().min(1).max(50),
});

export const departmentSchema = z.object({
  institution_id: z.string().uuid(),
  name: z.string().trim().min(2, "Department name is required").max(140),
  code: z.string().trim().min(1, "Department code is required").max(24),
  description: z.string().trim().max(500).nullable().optional(),
  head_name: z.string().trim().max(140).nullable().optional(),
  contact_email: z.string().email().nullable().optional().or(z.literal("")),
  status: z.enum(["active", "inactive", "archived"]).default("active"),
});

export const academicSessionSchema = z
  .object({
    institution_id: z.string().uuid(),
    name: z.string().trim().min(2).max(80),
    start_date: z.string().min(1),
    end_date: z.string().min(1),
    is_current: z.boolean().default(false),
  })
  .refine((d) => new Date(d.end_date) >= new Date(d.start_date), {
    message: "End date must be after start date",
    path: ["end_date"],
  });

export const eventCategorySchema = z.object({
  institution_id: z.string().uuid(),
  name: z.string().trim().min(2).max(100),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(100)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  description: z.string().trim().max(400).nullable().optional(),
  color_hex: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#334155"),
});