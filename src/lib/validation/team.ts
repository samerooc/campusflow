import { z } from "zod";

export const createTeamSchema = z.object({
  event_id: z.string().uuid("Select an event"),
  name: z.string().trim().min(2, "Team name must be at least 2 characters").max(120),
});

export const inviteMemberSchema = z.object({
  team_id: z.string().uuid(),
  invited_email: z.string().trim().email("Enter a valid email address"),
});

export const joinTeamSchema = z.object({
  invite_code: z
    .string()
    .trim()
    .min(4, "Enter a valid team invitation code")
    .max(24),
});