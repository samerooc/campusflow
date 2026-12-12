import { z } from "zod";
import type { EventStatus } from "@/types/database";

export const ALLOWED_EVENT_TRANSITIONS: Record<EventStatus, EventStatus[]> = {
  draft: ["published", "registration_open", "cancelled", "archived"],
  published: ["registration_open", "registration_closed", "ongoing", "cancelled", "draft"],
  registration_open: ["registration_closed", "ongoing", "cancelled"],
  registration_closed: ["registration_open", "ongoing", "completed", "cancelled"],
  ongoing: ["completed", "cancelled"],
  completed: ["archived"],
  cancelled: ["archived"],
  archived: [],
};

export function canTransitionEventStatus(from: EventStatus, to: EventStatus): boolean {
  if (from === to) return true;
  return ALLOWED_EVENT_TRANSITIONS[from]?.includes(to) ?? false;
}

export const eventSchema = z
  .object({
    institution_id: z.string().uuid("Select an institution"),
    department_id: z.string().uuid().nullable().optional(),
    academic_session_id: z.string().uuid().nullable().optional(),
    category_id: z.string().uuid().nullable().optional(),
    title: z.string().trim().min(3, "Title must be at least 3 characters").max(200),
    slug: z
      .string()
      .trim()
      .min(3)
      .max(180)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must be lowercase alphanumeric with hyphens"),
    short_summary: z.string().trim().max(320).nullable().optional(),
    description: z.string().trim().min(10, "Provide a clear event description"),
    cover_image_url: z.string().url().nullable().optional().or(z.literal("")),
    event_type: z.string().trim().min(2, "Specify event type").max(80),
    tags: z.array(z.string().trim().min(1)).default([]),
    organizer_name: z.string().trim().min(2, "Organizer name is required").max(140),
    contact_email: z.string().email("Invalid contact email").nullable().optional().or(z.literal("")),
    contact_phone: z.string().trim().max(30).nullable().optional(),
    delivery_mode: z.enum(["online", "offline", "hybrid"]),
    venue_name: z.string().trim().max(180).nullable().optional(),
    venue_address: z.string().trim().max(300).nullable().optional(),
    meeting_url: z.string().url("Invalid meeting URL").nullable().optional().or(z.literal("")),
    meeting_instructions: z.string().trim().max(500).nullable().optional(),
    start_at: z.string().min(1, "Start date/time is required"),
    end_at: z.string().min(1, "End date/time is required"),
    registration_open_at: z.string().nullable().optional(),
    registration_close_at: z.string().nullable().optional(),
    max_capacity: z.coerce.number().int().positive().nullable().optional(),
    waitlist_enabled: z.boolean().default(true),
    participation_mode: z.enum(["individual", "team", "both"]),
    min_team_size: z.coerce.number().int().min(1).default(1),
    max_team_size: z.coerce.number().int().min(1).default(1),
    eligibility_criteria: z.string().trim().max(1000).nullable().optional(),
    participation_rules: z.string().trim().max(2000).nullable().optional(),
    is_paid: z.boolean().default(false),
    fee_amount: z.coerce.number().min(0).default(0),
    fee_currency: z.string().trim().min(3).max(5).default("INR"),
    visibility: z.enum(["public", "institution_only", "unlisted"]).default("public"),
    approval_required: z.boolean().default(false),
    allow_cancellation: z.boolean().default(true),
  })
  .refine((data) => new Date(data.end_at) >= new Date(data.start_at), {
    message: "End date/time must be after start date/time",
    path: ["end_at"],
  })
  .refine((data) => data.max_team_size >= data.min_team_size, {
    message: "Max team size must be greater than or equal to min team size",
    path: ["max_team_size"],
  })
  .refine(
    (data) =>
      !data.registration_open_at ||
      !data.registration_close_at ||
      new Date(data.registration_close_at) >= new Date(data.registration_open_at),
    {
      message: "Registration closing date must be after opening date",
      path: ["registration_close_at"],
    }
  );

export const eventSessionSchema = z
  .object({
    title: z.string().trim().min(2).max(180),
    description: z.string().trim().max(1000).nullable().optional(),
    start_at: z.string().min(1),
    end_at: z.string().min(1),
    venue_room: z.string().trim().max(140).nullable().optional(),
    speaker_name: z.string().trim().max(140).nullable().optional(),
    speaker_bio: z.string().trim().max(500).nullable().optional(),
    capacity: z.coerce.number().int().positive().nullable().optional(),
    requires_session_registration: z.boolean().default(false),
    sort_order: z.coerce.number().int().default(0),
  })
  .refine((d) => new Date(d.end_at) >= new Date(d.start_at), {
    message: "Session end time must be after start time",
    path: ["end_at"],
  });