export type UserRoleKey =
  | "super_admin"
  | "institution_admin"
  | "event_admin"
  | "event_coordinator"
  | "registration_manager"
  | "check_in_staff"
  | "participant";

export type EventStatus =
  | "draft"
  | "published"
  | "registration_open"
  | "registration_closed"
  | "ongoing"
  | "completed"
  | "cancelled"
  | "archived";

export type DeliveryMode = "online" | "offline" | "hybrid";
export type ParticipationMode = "individual" | "team" | "both";
export type RegistrationStatus = "pending" | "approved" | "rejected" | "waitlisted" | "cancelled";

export type DynamicFieldType =
  | "text"
  | "textarea"
  | "email"
  | "phone"
  | "number"
  | "dropdown"
  | "checkbox"
  | "radio"
  | "date";

export interface EventCategory {
  id: string;
  institution_id: string;
  name: string;
  slug: string;
  color_hex: string | null;
  is_active: boolean;
}

export interface RegistrationField {
  id: string;
  form_id: string;
  field_key: string;
  label: string;
  field_type: DynamicFieldType;
  placeholder: string | null;
  help_text: string | null;
  is_required: boolean;
  is_team_field: boolean;
  options: string[];
  sort_order: number;
}

export interface EventRecord {
  id: string;
  institution_id: string;
  category_id: string | null;
  created_by: string;
  title: string;
  slug: string;
  short_summary: string | null;
  description: string;
  cover_image_url: string | null;
  event_type: string;
  organizer_name: string;
  delivery_mode: DeliveryMode;
  venue_name: string | null;
  venue_address: string | null;
  meeting_url: string | null;
  start_at: string;
  end_at: string;
  registration_open_at: string | null;
  registration_close_at: string | null;
  max_capacity: number | null;
  participation_mode: ParticipationMode;
  min_team_size: number;
  max_team_size: number;
  approval_required: boolean;
  allow_cancellation: boolean;
  visibility: "public" | "institution_only" | "unlisted";
  status: EventStatus;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  category?: EventCategory | null;
  institution?: { id: string; name: string; slug: string } | null;
  registration_count?: number;
}

export interface RegistrationAnswer {
  id: string;
  registration_id: string;
  field_id: string | null;
  field_key: string;
  field_label_snapshot: string;
  value_text: string | null;
  value_json: unknown;
}

export interface RegistrationRecord {
  id: string;
  event_id: string;
  participant_id: string | null;
  participant_email_snapshot: string;
  participant_name_snapshot: string;
  team_id: string | null;
  registration_code: string;
  status: RegistrationStatus;
  rejection_reason: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  consent_accepted: boolean;
  submitted_at: string;
  event?: EventRecord | null;
  team?: { id: string; name: string } | null;
  answers?: RegistrationAnswer[];
}

export interface AnnouncementRecord {
  id: string;
  institution_id: string;
  event_id: string | null;
  title: string;
  body: string;
  audience: string;
  published_at: string;
}

export interface UserContext {
  userId: string;
  email: string;
  fullName: string;
  phone: string | null;
  roleKey: UserRoleKey;
  institutionId: string | null;
  institutionName: string | null;
  isOrganizer: boolean;
}