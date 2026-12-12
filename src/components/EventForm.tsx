"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, Loader2, Plus, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type {
  DeliveryMode,
  DynamicFieldType,
  EventCategory,
  EventRecord,
  EventStatus,
  ParticipationMode,
  RegistrationField,
} from "@/lib/types";
import { isValidHttpUrl, slugify, toDatetimeLocalValue } from "@/lib/utils";

interface DraftField {
  id?: string;
  label: string;
  field_type: DynamicFieldType;
  placeholder: string;
  is_required: boolean;
  optionsText: string;
}

interface EventFormProps {
  userId: string;
  institutionId: string;
  institutionName: string;
  categories: EventCategory[];
  existingEvent?: EventRecord | null;
  existingFields?: RegistrationField[];
}

export function EventForm({
  userId,
  institutionId,
  institutionName,
  categories: initialCategories,
  existingEvent,
  existingFields = [],
}: EventFormProps) {
  const router = useRouter();
  const isEditing = Boolean(existingEvent);

  const [categories, setCategories] = useState<EventCategory[]>(initialCategories);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [addingCategory, setAddingCategory] = useState(false);

  const [title, setTitle] = useState(existingEvent?.title ?? "");
  const [description, setDescription] = useState(existingEvent?.description ?? "");
  const [categoryId, setCategoryId] = useState(existingEvent?.category_id ?? "");
  const [coverImageUrl, setCoverImageUrl] = useState(existingEvent?.cover_image_url ?? "");
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>(
    existingEvent?.delivery_mode ?? "offline"
  );
  const [venueName, setVenueName] = useState(existingEvent?.venue_name ?? "");
  const [venueAddress, setVenueAddress] = useState(existingEvent?.venue_address ?? "");
  const [meetingUrl, setMeetingUrl] = useState(existingEvent?.meeting_url ?? "");
  const [startAt, setStartAt] = useState(toDatetimeLocalValue(existingEvent?.start_at));
  const [endAt, setEndAt] = useState(toDatetimeLocalValue(existingEvent?.end_at));
  const [registrationDeadline, setRegistrationDeadline] = useState(
    toDatetimeLocalValue(existingEvent?.registration_close_at)
  );
  const [maxCapacity, setMaxCapacity] = useState(
    existingEvent?.max_capacity ? String(existingEvent.max_capacity) : ""
  );
  const [participationMode, setParticipationMode] = useState<ParticipationMode>(
    existingEvent?.participation_mode ?? "individual"
  );
  const [minTeamSize, setMinTeamSize] = useState(String(existingEvent?.min_team_size ?? 2));
  const [maxTeamSize, setMaxTeamSize] = useState(String(existingEvent?.max_team_size ?? 4));
  const [approvalRequired, setApprovalRequired] = useState(
    existingEvent?.approval_required ?? true
  );
  const [status, setStatus] = useState<EventStatus>(existingEvent?.status ?? "published");

  const [fields, setFields] = useState<DraftField[]>(
    existingFields.map((f) => ({
      id: f.id,
      label: f.label,
      field_type: f.field_type,
      placeholder: f.placeholder ?? "",
      is_required: f.is_required,
      optionsText: Array.isArray(f.options) ? f.options.join(", ") : "",
    }))
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleAddCategory() {
    const trimmed = newCategoryName.trim();
    if (trimmed.length < 2) return;

    setAddingCategory(true);
    setError(null);
    const supabase = createClient();
    const slug = slugify(trimmed);

    const { data, error: catError } = await supabase
      .from("event_categories")
      .insert({
        institution_id: institutionId,
        name: trimmed,
        slug,
      })
      .select("*")
      .single();

    if (catError) {
      setError(catError.message);
      setAddingCategory(false);
      return;
    }

    const created = data as EventCategory;
    setCategories((prev) => [...prev, created]);
    setCategoryId(created.id);
    setNewCategoryName("");
    setAddingCategory(false);
  }

  function addCustomField() {
    setFields((prev) => [
      ...prev,
      {
        label: "",
        field_type: "text",
        placeholder: "",
        is_required: false,
        optionsText: "",
      },
    ]);
  }

  function removeCustomField(index: number) {
    setFields((prev) => prev.filter((_, i) => i !== index));
  }

  function updateCustomField(index: number, patch: Partial<DraftField>) {
    setFields((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (title.trim().length < 3) {
      setError("Event name must be at least 3 characters.");
      return;
    }
    if (!startAt || !endAt) {
      setError("Please select both start and end date/time.");
      return;
    }
    const startDate = new Date(startAt);
    const endDate = new Date(endAt);
    if (endDate < startDate) {
      setError("End date/time must be after start date/time.");
      return;
    }
    if (coverImageUrl.trim() && !isValidHttpUrl(coverImageUrl.trim())) {
      setError("Event image URL must be a valid http:// or https:// URL.");
      return;
    }
    if (deliveryMode !== "online" && !venueName.trim()) {
      setError("Please enter a venue name for in-person or hybrid events.");
      return;
    }

    const parsedCap = maxCapacity.trim() ? Number(maxCapacity) : null;
    if (parsedCap !== null && (!Number.isInteger(parsedCap) || parsedCap <= 0)) {
      setError("Maximum participants must be a positive whole number.");
      return;
    }

    for (const f of fields) {
      if (!f.label.trim()) {
        setError("All custom registration fields must have a label.");
        return;
      }
      if (f.field_type === "dropdown" && !f.optionsText.trim()) {
        setError(`Please provide comma-separated options for dropdown "${f.label}".`);
        return;
      }
    }

    setSaving(true);
    const supabase = createClient();

    const selectedCategory = categories.find((c) => c.id === categoryId);
    const eventSlug =
      existingEvent?.slug ||
      `${slugify(title)}-${Math.random().toString(36).slice(2, 7)}`;

    const payload = {
      institution_id: institutionId,
      category_id: categoryId || null,
      created_by: existingEvent?.created_by ?? userId,
      title: title.trim(),
      slug: eventSlug,
      description: description.trim(),
      short_summary: description.trim().slice(0, 160) || null,
      cover_image_url: coverImageUrl.trim() || null,
      event_type: selectedCategory?.slug || "general",
      organizer_name: institutionName,
      delivery_mode: deliveryMode,
      venue_name: deliveryMode === "online" ? null : venueName.trim(),
      venue_address: deliveryMode === "online" ? null : venueAddress.trim() || null,
      meeting_url: deliveryMode === "offline" ? null : meetingUrl.trim() || null,
      start_at: startDate.toISOString(),
      end_at: endDate.toISOString(),
      registration_close_at: registrationDeadline
        ? new Date(registrationDeadline).toISOString()
        : null,
      max_capacity: parsedCap,
      participation_mode: participationMode,
      min_team_size: participationMode === "individual" ? 1 : Math.max(1, Number(minTeamSize) || 2),
      max_team_size:
        participationMode === "individual"
          ? 1
          : Math.max(Number(minTeamSize) || 2, Number(maxTeamSize) || 4),
      approval_required: approvalRequired,
      status,
      published_at:
        status === "published" || status === "registration_open"
          ? existingEvent?.published_at || new Date().toISOString()
          : existingEvent?.published_at || null,
    };

    let eventId = existingEvent?.id;

    if (isEditing && eventId) {
      const { error: updateError } = await supabase
        .from("events")
        .update(payload)
        .eq("id", eventId);

      if (updateError) {
        setError(updateError.message);
        setSaving(false);
        return;
      }
    } else {
      const { data: inserted, error: insertError } = await supabase
        .from("events")
        .insert(payload)
        .select("id")
        .single();

      if (insertError) {
        setError(insertError.message);
        setSaving(false);
        return;
      }
      eventId = inserted.id;
    }

    const { data: formRow, error: formError } = await supabase
      .from("registration_forms")
      .upsert({ event_id: eventId, is_active: true }, { onConflict: "event_id" })
      .select("id")
      .single();

    if (formError) {
      setError(formError.message);
      setSaving(false);
      return;
    }

    await supabase.from("registration_fields").delete().eq("form_id", formRow.id);

    if (fields.length > 0) {
      const usedKeys = new Set<string>();
      const fieldRows = fields.map((f, index) => {
        let key = slugify(f.label).replace(/-/g, "_");
        if (!key) key = `field_${index + 1}`;
        while (usedKeys.has(key)) {
          key = `${key}_${index + 1}`;
        }
        usedKeys.add(key);

        const options =
          f.field_type === "dropdown"
            ? f.optionsText
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean)
            : [];

        return {
          form_id: formRow.id,
          field_key: key,
          label: f.label.trim(),
          field_type: f.field_type,
          placeholder: f.placeholder.trim() || null,
          is_required: f.is_required,
          options,
          sort_order: index,
        };
      });

      const { error: fieldsError } = await supabase
        .from("registration_fields")
        .insert(fieldRows);

      if (fieldsError) {
        setError(fieldsError.message);
        setSaving(false);
        return;
      }
    }

    router.push("/organizer/events");
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <Link
          href="/organizer/events"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to events
        </Link>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900">
          {isEditing ? "Edit Event" : "Create New Event"}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Configure event details, schedule, capacity, and custom registration fields.
        </p>
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <section className="rounded-lg border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Event Details</h2>

          <div>
            <label className="block text-sm font-medium text-slate-700">
              Event Name <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Annual Tech Symposium"
              className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">Description</label>
            <textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the agenda, eligibility, and what participants should expect..."
              className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">Category</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700"
              >
                <option value="">General</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
              <div className="mt-2 flex gap-2">
                <input
                  type="text"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder="New category name"
                  className="flex-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={addingCategory || newCategoryName.trim().length < 2}
                  onClick={handleAddCategory}
                  className="rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                >
                  {addingCategory ? "Adding..." : "Add"}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Event Image URL <span className="text-xs font-normal text-slate-400">(optional)</span>
              </label>
              <input
                type="url"
                value={coverImageUrl}
                onChange={(e) => setCoverImageUrl(e.target.value)}
                placeholder="https://example.com/banner.jpg"
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700"
              />
            </div>
          </div>
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Schedule &amp; Venue</h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Start Date &amp; Time <span className="text-red-600">*</span>
              </label>
              <input
                type="datetime-local"
                required
                value={startAt}
                onChange={(e) => setStartAt(e.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                End Date &amp; Time <span className="text-red-600">*</span>
              </label>
              <input
                type="datetime-local"
                required
                value={endAt}
                onChange={(e) => setEndAt(e.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Registration Deadline
              </label>
              <input
                type="datetime-local"
                value={registrationDeadline}
                onChange={(e) => setRegistrationDeadline(e.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-sm font-medium text-slate-700">Format</label>
              <select
                value={deliveryMode}
                onChange={(e) => setDeliveryMode(e.target.value as DeliveryMode)}
                className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700"
              >
                <option value="offline">In-person</option>
                <option value="online">Online</option>
                <option value="hybrid">Hybrid</option>
              </select>
            </div>

            {deliveryMode !== "online" && (
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Venue <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={venueName}
                  onChange={(e) => setVenueName(e.target.value)}
                  placeholder="Main Auditorium"
                  className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700"
                />
              </div>
            )}

            {deliveryMode !== "offline" && (
              <div>
                <label className="block text-sm font-medium text-slate-700">Meeting URL</label>
                <input
                  type="url"
                  value={meetingUrl}
                  onChange={(e) => setMeetingUrl(e.target.value)}
                  placeholder="https://meet.example.com/room"
                  className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700"
                />
              </div>
            )}
          </div>
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Capacity &amp; Participation</h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Maximum Participants
              </label>
              <input
                type="number"
                min={1}
                value={maxCapacity}
                onChange={(e) => setMaxCapacity(e.target.value)}
                placeholder="Unlimited if blank"
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Participation Mode
              </label>
              <select
                value={participationMode}
                onChange={(e) => setParticipationMode(e.target.value as ParticipationMode)}
                className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700"
              >
                <option value="individual">Individual</option>
                <option value="team">Team</option>
                <option value="both">Individual or Team</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">Publish Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as EventStatus)}
                className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700"
              >
                <option value="published">Published (Visible to participants)</option>
                <option value="draft">Draft (Hidden from public)</option>
                <option value="registration_closed">Registration Closed</option>
              </select>
            </div>
          </div>

          {participationMode !== "individual" && (
            <div className="grid grid-cols-2 gap-4 sm:w-1/2">
              <div>
                <label className="block text-sm font-medium text-slate-700">Min Team Size</label>
                <input
                  type="number"
                  min={1}
                  value={minTeamSize}
                  onChange={(e) => setMinTeamSize(e.target.value)}
                  className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Max Team Size</label>
                <input
                  type="number"
                  min={1}
                  value={maxTeamSize}
                  onChange={(e) => setMaxTeamSize(e.target.value)}
                  className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </div>
            </div>
          )}

          <label className="flex items-center gap-2.5 pt-1 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={approvalRequired}
              onChange={(e) => setApprovalRequired(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-700"
            />
            <span>Require organizer approval before confirming registrations</span>
          </label>
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Registration Form Fields</h2>
              <p className="text-xs text-slate-500">
                Name, Email, and Phone are always collected. Add custom fields below if needed.
              </p>
            </div>
            <button
              type="button"
              onClick={addCustomField}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Field
            </button>
          </div>

          {fields.length > 0 && (
            <div className="space-y-3">
              {fields.map((field, index) => (
                <div
                  key={index}
                  className="grid grid-cols-1 gap-3 rounded-md border border-slate-200 bg-slate-50 p-4 sm:grid-cols-12"
                >
                  <div className="sm:col-span-4">
                    <label className="block text-xs font-medium text-slate-600">Label</label>
                    <input
                      type="text"
                      required
                      value={field.label}
                      onChange={(e) => updateCustomField(index, { label: e.target.value })}
                      placeholder="e.g. Department or Roll Number"
                      className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-xs font-medium text-slate-600">Type</label>
                    <select
                      value={field.field_type}
                      onChange={(e) =>
                        updateCustomField(index, {
                          field_type: e.target.value as DynamicFieldType,
                        })
                      }
                      className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900"
                    >
                      <option value="text">Short Text</option>
                      <option value="textarea">Long Text</option>
                      <option value="number">Number</option>
                      <option value="dropdown">Dropdown</option>
                      <option value="checkbox">Checkbox</option>
                      <option value="date">Date</option>
                    </select>
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-xs font-medium text-slate-600">
                      {field.field_type === "dropdown" ? "Options (comma-separated)" : "Placeholder"}
                    </label>
                    <input
                      type="text"
                      value={
                        field.field_type === "dropdown" ? field.optionsText : field.placeholder
                      }
                      onChange={(e) =>
                        field.field_type === "dropdown"
                          ? updateCustomField(index, { optionsText: e.target.value })
                          : updateCustomField(index, { placeholder: e.target.value })
                      }
                      placeholder={
                        field.field_type === "dropdown" ? "Option A, Option B" : "Optional hint"
                      }
                      className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900"
                    />
                  </div>

                  <div className="flex items-end justify-between gap-2 sm:col-span-2">
                    <label className="flex items-center gap-1.5 pb-1.5 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={field.is_required}
                        onChange={(e) =>
                          updateCustomField(index, { is_required: e.target.checked })
                        }
                        className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-700"
                      />
                      Required
                    </label>
                    <button
                      type="button"
                      onClick={() => removeCustomField(index)}
                      className="rounded-md p-1.5 text-red-600 hover:bg-red-50"
                      title="Remove field"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <div className="flex items-center justify-end gap-3">
          <Link
            href="/organizer/events"
            className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-md bg-emerald-700 px-5 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {saving ? "Saving..." : isEditing ? "Save Changes" : "Create Event"}
          </button>
        </div>
      </form>
    </div>
  );
}