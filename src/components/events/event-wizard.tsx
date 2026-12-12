"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  addEventSessionAction,
  createEventAction,
  transitionEventStatusAction,
} from "@/lib/actions/events";
import { slugify } from "@/lib/utils";
import { FormBuilder } from "@/components/events/form-builder";
import { Alert, Button, Card, Input, Label, Select, Textarea } from "@/components/ui/primitives";

interface OptionItem {
  id: string;
  name: string;
}

export function EventWizard({
  institutions,
  departments,
  categories,
}: {
  institutions: OptionItem[];
  departments: OptionItem[];
  categories: OptionItem[];
}) {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [createdEventId, setCreatedEventId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    institution_id: institutions[0]?.id ?? "",
    department_id: "",
    category_id: "",
    title: "",
    slug: "",
    short_summary: "",
    description: "",
    event_type: "Workshop",
    tagsText: "",
    organizer_name: "",
    contact_email: "",
    contact_phone: "",
    delivery_mode: "offline" as "online" | "offline" | "hybrid",
    venue_name: "",
    venue_address: "",
    meeting_url: "",
    start_at: "",
    end_at: "",
    registration_open_at: "",
    registration_close_at: "",
    max_capacity: "",
    waitlist_enabled: true,
    participation_mode: "individual" as "individual" | "team" | "both",
    min_team_size: 1,
    max_team_size: 1,
    eligibility_criteria: "",
    participation_rules: "",
    is_paid: false,
    fee_amount: 0,
    fee_currency: "INR",
    visibility: "public" as "public" | "institution_only" | "unlisted",
    approval_required: false,
    allow_cancellation: true,
  });

  // Step 4 session draft
  const [sessionTitle, setSessionTitle] = useState("");
  const [sessionStart, setSessionStart] = useState("");
  const [sessionEnd, setSessionEnd] = useState("");
  const [sessionRoom, setSessionRoom] = useState("");
  const [sessionSpeaker, setSessionSpeaker] = useState("");
  const [sessionsAdded, setSessionsAdded] = useState<string[]>([]);

  async function handleCreateDraft() {
    setError(null);
    setSaving(true);
    try {
      const payload = {
        ...form,
        department_id: form.department_id || null,
        category_id: form.category_id || null,
        max_capacity: form.max_capacity ? Number(form.max_capacity) : null,
        tags: form.tagsText
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        registration_open_at: form.registration_open_at || null,
        registration_close_at: form.registration_close_at || null,
      };
      const res = await createEventAction(payload);
      if (!res.success || !res.data) {
        setError(res.error ?? "Failed to create event.");
        return;
      }
      setCreatedEventId(res.data.id);
      setStep(3);
    } finally {
      setSaving(false);
    }
  }

  async function handleAddSession(e: React.FormEvent) {
    e.preventDefault();
    if (!createdEventId) return;
    setError(null);
    const res = await addEventSessionAction(createdEventId, {
      title: sessionTitle,
      start_at: sessionStart,
      end_at: sessionEnd,
      venue_room: sessionRoom || null,
      speaker_name: sessionSpeaker || null,
    });
    if (!res.success) {
      setError(res.error ?? "Failed to add session.");
      return;
    }
    setSessionsAdded((prev) => [...prev, sessionTitle]);
    setSessionTitle("");
    setSessionRoom("");
    setSessionSpeaker("");
  }

  async function handlePublish(status: "published" | "registration_open") {
    if (!createdEventId) return;
    setSaving(true);
    setError(null);
    try {
      const res = await transitionEventStatusAction(createdEventId, status);
      if (!res.success) {
        setError(res.error ?? "Failed to publish.");
        return;
      }
      router.push(`/organizer/events/${createdEventId}`);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  const steps = [
    "1. Basic Info",
    "2. Configuration",
    "3. Registration Form",
    "4. Schedule",
    "5. Publish",
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {steps.map((label, idx) => {
          const sNum = idx + 1;
          const active = step === sNum;
          const disabled = sNum > 2 && !createdEventId;
          return (
            <button
              key={label}
              type="button"
              disabled={disabled}
              onClick={() => setStep(sNum)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                active
                  ? "bg-slate-900 text-white"
                  : "bg-white border border-slate-200 text-slate-600 disabled:opacity-40"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {error ? <Alert tone="danger">{error}</Alert> : null}

      {step === 1 ? (
        <Card className="p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Step 1: Basic Information</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>Institution *</Label>
              <Select
                value={form.institution_id}
                onChange={(e) => setForm({ ...form, institution_id: e.target.value })}
              >
                {institutions.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Department</Label>
              <Select
                value={form.department_id}
                onChange={(e) => setForm({ ...form, department_id: e.target.value })}
              >
                <option value="">Institution-wide / None</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Event Title *</Label>
              <Input
                value={form.title}
                onChange={(e) =>
                  setForm({
                    ...form,
                    title: e.target.value,
                    slug: form.slug || slugify(e.target.value),
                  })
                }
                placeholder="e.g. Annual Engineering Symposium"
              />
            </div>
            <div>
              <Label>URL Slug *</Label>
              <Input
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: slugify(e.target.value) })}
              />
            </div>
            <div>
              <Label>Event Type *</Label>
              <Input
                value={form.event_type}
                onChange={(e) => setForm({ ...form, event_type: e.target.value })}
                placeholder="Hackathon, Workshop, Seminar, Cultural..."
              />
            </div>
            <div>
              <Label>Category</Label>
              <Select
                value={form.category_id}
                onChange={(e) => setForm({ ...form, category_id: e.target.value })}
              >
                <option value="">Uncategorized</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Organizer Name *</Label>
              <Input
                value={form.organizer_name}
                onChange={(e) => setForm({ ...form, organizer_name: e.target.value })}
                placeholder="Department / Club / Committee name"
              />
            </div>
            <div>
              <Label>Contact Email</Label>
              <Input
                type="email"
                value={form.contact_email}
                onChange={(e) => setForm({ ...form, contact_email: e.target.value })}
              />
            </div>
          </div>
          <div>
            <Label>Short Summary</Label>
            <Input
              value={form.short_summary}
              onChange={(e) => setForm({ ...form, short_summary: e.target.value })}
            />
          </div>
          <div>
            <Label>Full Description *</Label>
            <Textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>
          <div className="flex justify-end">
            <Button type="button" onClick={() => setStep(2)}>
              Next: Event Configuration &rarr;
            </Button>
          </div>
        </Card>
      ) : null}

      {step === 2 ? (
        <Card className="p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Step 2: Event Configuration</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>Delivery Mode</Label>
              <Select
                value={form.delivery_mode}
                onChange={(e) =>
                  setForm({
                    ...form,
                    delivery_mode: e.target.value as "online" | "offline" | "hybrid",
                  })
                }
              >
                <option value="offline">Offline (In-person)</option>
                <option value="online">Online</option>
                <option value="hybrid">Hybrid</option>
              </Select>
            </div>
            <div>
              <Label>Venue Name</Label>
              <Input
                value={form.venue_name}
                onChange={(e) => setForm({ ...form, venue_name: e.target.value })}
              />
            </div>
            <div>
              <Label>Event Start *</Label>
              <Input
                type="datetime-local"
                value={form.start_at}
                onChange={(e) => setForm({ ...form, start_at: e.target.value })}
              />
            </div>
            <div>
              <Label>Event End *</Label>
              <Input
                type="datetime-local"
                value={form.end_at}
                onChange={(e) => setForm({ ...form, end_at: e.target.value })}
              />
            </div>
            <div>
              <Label>Registration Opens</Label>
              <Input
                type="datetime-local"
                value={form.registration_open_at}
                onChange={(e) => setForm({ ...form, registration_open_at: e.target.value })}
              />
            </div>
            <div>
              <Label>Registration Closes</Label>
              <Input
                type="datetime-local"
                value={form.registration_close_at}
                onChange={(e) => setForm({ ...form, registration_close_at: e.target.value })}
              />
            </div>
            <div>
              <Label>Max Capacity (blank = unlimited)</Label>
              <Input
                type="number"
                min={1}
                value={form.max_capacity}
                onChange={(e) => setForm({ ...form, max_capacity: e.target.value })}
              />
            </div>
            <div>
              <Label>Participation Mode</Label>
              <Select
                value={form.participation_mode}
                onChange={(e) =>
                  setForm({
                    ...form,
                    participation_mode: e.target.value as "individual" | "team" | "both",
                  })
                }
              >
                <option value="individual">Individual</option>
                <option value="team">Team Only</option>
                <option value="both">Individual or Team</option>
              </Select>
            </div>
            {form.participation_mode !== "individual" ? (
              <>
                <div>
                  <Label>Min Team Size</Label>
                  <Input
                    type="number"
                    min={1}
                    value={form.min_team_size}
                    onChange={(e) =>
                      setForm({ ...form, min_team_size: Number(e.target.value) || 1 })
                    }
                  />
                </div>
                <div>
                  <Label>Max Team Size</Label>
                  <Input
                    type="number"
                    min={1}
                    value={form.max_team_size}
                    onChange={(e) =>
                      setForm({ ...form, max_team_size: Number(e.target.value) || 1 })
                    }
                  />
                </div>
              </>
            ) : null}
          </div>

          <div className="flex flex-wrap gap-6 pt-2 text-xs text-slate-700">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.approval_required}
                onChange={(e) => setForm({ ...form, approval_required: e.target.checked })}
              />
              Require organizer approval
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.waitlist_enabled}
                onChange={(e) => setForm({ ...form, waitlist_enabled: e.target.checked })}
              />
              Enable waitlist when full
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.allow_cancellation}
                onChange={(e) => setForm({ ...form, allow_cancellation: e.target.checked })}
              />
              Allow participant cancellation
            </label>
          </div>

          <div className="flex justify-between pt-2">
            <Button type="button" variant="outline" onClick={() => setStep(1)}>
              &larr; Back
            </Button>
            <Button type="button" onClick={handleCreateDraft} disabled={saving}>
              {saving ? "Creating Draft..." : "Save Draft & Build Form"}
            </Button>
          </div>
        </Card>
      ) : null}

      {step === 3 && createdEventId ? (
        <Card className="p-6 space-y-4">
          <FormBuilder
            eventId={createdEventId}
            initialConsent="I confirm that all information provided is accurate and I agree to abide by the event rules."
            initialConfirmation="Your registration has been recorded."
            initialFields={[]}
            onSaved={() => setStep(4)}
          />
          <div className="flex justify-end">
            <Button type="button" variant="outline" onClick={() => setStep(4)}>
              Skip / Next: Schedule &rarr;
            </Button>
          </div>
        </Card>
      ) : null}

      {step === 4 && createdEventId ? (
        <Card className="p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Step 4: Schedule Builder</h2>
          <form onSubmit={handleAddSession} className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label>Session Title</Label>
              <Input
                required
                value={sessionTitle}
                onChange={(e) => setSessionTitle(e.target.value)}
                placeholder="Opening Keynote"
              />
            </div>
            <div>
              <Label>Start Time</Label>
              <Input
                type="datetime-local"
                required
                value={sessionStart}
                onChange={(e) => setSessionStart(e.target.value)}
              />
            </div>
            <div>
              <Label>End Time</Label>
              <Input
                type="datetime-local"
                required
                value={sessionEnd}
                onChange={(e) => setSessionEnd(e.target.value)}
              />
            </div>
            <div>
              <Label>Venue / Room</Label>
              <Input value={sessionRoom} onChange={(e) => setSessionRoom(e.target.value)} />
            </div>
            <div>
              <Label>Speaker / Instructor</Label>
              <Input value={sessionSpeaker} onChange={(e) => setSessionSpeaker(e.target.value)} />
            </div>
            <div className="sm:col-span-2 flex justify-end">
              <Button type="submit" variant="outline" size="sm">
                Add Session
              </Button>
            </div>
          </form>

          {sessionsAdded.length > 0 ? (
            <div className="text-xs text-slate-600">
              Added sessions: {sessionsAdded.join(", ")}
            </div>
          ) : null}

          <div className="flex justify-end pt-2">
            <Button type="button" onClick={() => setStep(5)}>
              Next: Publishing &rarr;
            </Button>
          </div>
        </Card>
      ) : null}

      {step === 5 && createdEventId ? (
        <Card className="p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Step 5: Publish Event</h2>
          <p className="text-sm text-slate-600">
            Your event draft is saved. Choose whether to publish it with registration open immediately
            or keep it as a draft.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button
              type="button"
              onClick={() => handlePublish("registration_open")}
              disabled={saving}
            >
              Publish &amp; Open Registration
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => handlePublish("published")}
              disabled={saving}
            >
              Publish (Registration Scheduled)
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => router.push(`/organizer/events/${createdEventId}`)}
            >
              Keep as Draft
            </Button>
          </div>
        </Card>
      ) : null}
    </div>
  );
}