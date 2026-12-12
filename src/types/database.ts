export type RoleKey =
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
export type EventVisibility = "public" | "institution_only" | "unlisted";
export type RegistrationStatus = "pending" | "approved" | "rejected" | "waitlisted" | "cancelled";
export type FieldType =
  | "text"
  | "textarea"
  | "email"
  | "phone"
  | "number"
  | "dropdown"
  | "checkbox"
  | "radio"
  | "date"
  | "file";

export interface Institution {
  id: string;
  name: string;
  slug: string;
  short_name: string | null;
  logo_url: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  postal_code: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  website_url: string | null;
  social_links: Record<string, string>;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface InstitutionSettings {
  id: string;
  institution_id: string;
  brand_accent_color: string;
  timezone: string;
  date_format: string;
  time_format: string;
  allow_public_registration: boolean;
  require_email_verification: boolean;
  default_approval_required: boolean;
  allow_external_participants: boolean;
  custom_registration_policy: string | null;
  max_upload_size_mb: number;
}

export interface Department {
  id: string;
  institution_id: string;
  name: string;
  code: string;
  description: string | null;
  head_name: string | null;
  contact_email: string | null;
  status: "active" | "inactive" | "archived";
  created_at: string;
}

export interface AcademicSession {
  id: string;
  institution_id: string;
  name: string;
  start_date: string;
  end_date: string;
  is_current: boolean;
  status: "active" | "archived";
}

export interface EventCategory {
  id: string;
  institution_id: string;
  name: string;
  slug: string;
  description: string | null;
  color_hex: string | null;
  is_active: boolean;
}

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  avatar_url: string | null;
  student_or_employee_id: string | null;
  primary_institution_id: string | null;
  primary_department_id: string | null;
  bio: string | null;
  is_active: boolean;
  created_at: string;
}

export interface EventRecord {
  id: string;
  institution_id: string;
  department_id: string | null;
  academic_session_id: string | null;
  category_id: string | null;
  created_by: string;
  title: string;
  slug: string;
  short_summary: string | null;
  description: string;
  cover_image_url: string | null;
  event_type: string;
  tags: string[];
  organizer_name: string;
  contact_email: string | null;
  contact_phone: string | null;
  delivery_mode: DeliveryMode;
  venue_name: string | null;
  venue_address: string | null;
  meeting_url: string | null;
  meeting_instructions: string | null;
  start_at: string;
  end_at: string;
  registration_open_at: string | null;
  registration_close_at: string | null;
  max_capacity: number | null;
  waitlist_enabled: boolean;
  participation_mode: ParticipationMode;
  min_team_size: number;
  max_team_size: number;
  eligibility_criteria: string | null;
  participation_rules: string | null;
  is_paid: boolean;
  fee_amount: number;
  fee_currency: string;
  visibility: EventVisibility;
  approval_required: boolean;
  allow_cancellation: boolean;
  cancellation_deadline_at: string | null;
  status: EventStatus;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface EventSession {
  id: string;
  event_id: string;
  title: string;
  description: string | null;
  start_at: string;
  end_at: string;
  venue_room: string | null;
  speaker_name: string | null;
  speaker_bio: string | null;
  capacity: number | null;
  requires_session_registration: boolean;
  sort_order: number;
}

export interface RegistrationFieldValidation {
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  pattern?: string;
  acceptedMimeTypes?: string[];
  maxFileSizeMb?: number;
}

export interface RegistrationFieldCondition {
  dependsOnKey: string;
  operator: "equals" | "not_equals" | "contains";
  value: string;
}

export interface RegistrationField {
  id: string;
  form_id: string;
  field_key: string;
  label: string;
  field_type: FieldType;
  placeholder: string | null;
  help_text: string | null;
  is_required: boolean;
  is_team_field: boolean;
  options: string[];
  validation_rules: RegistrationFieldValidation;
  conditional_rule: RegistrationFieldCondition | null;
  sort_order: number;
}

export interface RegistrationForm {
  id: string;
  event_id: string;
  consent_statement: string | null;
  confirmation_message: string | null;
  team_questions: unknown[];
  is_active: boolean;
}

export interface RegistrationRecord {
  id: string;
  event_id: string;
  participant_id: string | null;
  participant_email_snapshot: string;
  participant_name_snapshot: string;
  team_id: string | null;
  registration_code: string;
  qr_nonce: string;
  status: RegistrationStatus;
  internal_notes: string | null;
  rejection_reason: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  cancelled_at: string | null;
  consent_accepted: boolean;
  submitted_at: string;
}

export interface NotificationRecord {
  id: string;
  user_id: string;
  event_id: string | null;
  type: string;
  title: string;
  message: string;
  action_url: string | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}