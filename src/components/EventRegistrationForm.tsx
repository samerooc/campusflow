"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { EventRecord, RegistrationField, RegistrationRecord, UserContext } from "@/lib/types";
import { RegistrationStatusBadge } from "@/components/StatusBadge";

interface EventRegistrationFormProps {
  event: EventRecord;
  fields: RegistrationField[];
  user: UserContext | null;
  existingRegistration: RegistrationRecord | null;
  activeRegistrationCount: number;
}

export function EventRegistrationForm({
  event,
  fields,
  user,
  existingRegistration,
  activeRegistrationCount,
}: EventRegistrationFormProps) {
  const router = useRouter();
  const [fullName, setFullName] = useState(user?.fullName ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [teamName, setTeamName] = useState("");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [consent, setConsent] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    id: string;
    registration_code: string;
    status: string;
  } | null>(null);

  const now = new Date();
  const deadlinePassed =
    event.registration_close_at !== null && new Date(event.registration_close_at) < now;
  const capacityFull =
    event.max_capacity !== null && activeRegistrationCount >= event.max_capacity;
  const registrationClosed =
    event.status !== "published" && event.status !== "registration_open";

  if (!user) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-6">
        <h2 className="text-base font-semibold text-slate-900">Register for this event</h2>
        <p className="mt-1.5 text-sm text-slate-600">
          Sign in or create a participant account to submit your registration and track approval status.
        </p>
        <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
          <Link
            href={`/login?next=/events/${event.slug}`}
            className="flex-1 rounded-md bg-emerald-700 px-4 py-2 text-center text-sm font-medium text-white hover:bg-emerald-800"
          >
            Log in to Register
          </Link>
          <Link
            href="/signup"
            className="flex-1 rounded-md border border-slate-300 bg-white px-4 py-2 text-center text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Create Account
          </Link>
        </div>
      </div>
    );
  }

  if (existingRegistration && !result) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900">Your Registration</h2>
          <RegistrationStatusBadge status={existingRegistration.status} />
        </div>
        <div className="mt-4 space-y-2 rounded-md border border-slate-200 bg-slate-50 p-4 text-sm">
          <div className="flex justify-between">
            <span className="text-slate-500">Registration Code</span>
            <span className="font-mono font-semibold text-slate-900">
              {existingRegistration.registration_code}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Participant</span>
            <span className="font-medium text-slate-900">
              {existingRegistration.participant_name_snapshot}
            </span>
          </div>
          {existingRegistration.rejection_reason && (
            <div className="border-t border-slate-200 pt-2 text-xs text-red-700">
              Reason: {existingRegistration.rejection_reason}
            </div>
          )}
        </div>
        <Link
          href="/my-registrations"
          className="mt-4 block w-full rounded-md border border-slate-300 bg-white px-4 py-2 text-center text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          View in My Registrations
        </Link>
      </div>
    );
  }

  if (result) {
    return (
      <div className="rounded-lg border border-emerald-200 bg-white p-6">
        <div className="flex items-center gap-2.5 text-emerald-700">
          <CheckCircle2 className="h-5 w-5" />
          <h2 className="text-base font-semibold text-slate-900">Registration Submitted</h2>
        </div>
        <p className="mt-2 text-sm text-slate-600">
          Your registration has been recorded in CampusFlow.
        </p>
        <div className="mt-4 space-y-2 rounded-md border border-slate-200 bg-slate-50 p-4 text-sm">
          <div className="flex justify-between">
            <span className="text-slate-500">Registration Code</span>
            <span className="font-mono font-semibold text-slate-900">
              {result.registration_code}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500">Status</span>
            <RegistrationStatusBadge status={result.status} />
          </div>
        </div>
        <Link
          href="/my-registrations"
          className="mt-4 block w-full rounded-md bg-emerald-700 px-4 py-2 text-center text-sm font-medium text-white hover:bg-emerald-800"
        >
          Go to My Registrations
        </Link>
      </div>
    );
  }

  if (registrationClosed || deadlinePassed || capacityFull) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-6">
        <h2 className="text-base font-semibold text-slate-900">Registration Unavailable</h2>
        <p className="mt-1.5 text-sm text-slate-600">
          {capacityFull
            ? "This event has reached its maximum participant capacity."
            : deadlinePassed
            ? "The registration deadline for this event has passed."
            : "Registrations are currently closed for this event."}
        </p>
      </div>
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (fullName.trim().length < 2) {
      setError("Please enter your full name.");
      return;
    }
    if (!email.trim() || !email.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    if (event.participation_mode === "team" && teamName.trim().length < 2) {
      setError("Please enter a team name.");
      return;
    }

    for (const field of fields) {
      if (field.is_required && !(answers[field.field_key] ?? "").trim()) {
        setError(`Please fill in "${field.label}".`);
        return;
      }
    }

    if (!consent) {
      setError("Please accept the participation confirmation.");
      return;
    }

    setLoading(true);
    const supabase = createClient();

    const formattedAnswers = fields
      .filter((f) => (answers[f.field_key] ?? "").trim() !== "")
      .map((f) => ({
        field_id: f.id,
        field_key: f.field_key,
        field_label: f.label,
        value_text: answers[f.field_key] ?? "",
      }));

    const { data, error: rpcError } = await supabase.rpc("register_for_event", {
      p_event_id: event.id,
      p_full_name: fullName.trim(),
      p_email: email.trim(),
      p_phone: phone.trim() || null,
      p_team_name: teamName.trim() || null,
      p_answers: formattedAnswers,
      p_consent_accepted: consent,
    });

    if (rpcError) {
      setError(rpcError.message);
      setLoading(false);
      return;
    }

    setResult(data as { id: string; registration_code: string; status: string });
    setLoading(false);
    router.refresh();
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-6">
      <h2 className="text-base font-semibold text-slate-900">Register for Event</h2>
      <p className="mt-1 text-xs text-slate-500">
        {event.approval_required
          ? "Organizer approval is required after submission."
          : "Instant confirmation upon submission."}
      </p>

      {error && (
        <div className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700">
            Full Name <span className="text-red-600">*</span>
          </label>
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700">
            Email <span className="text-red-600">*</span>
          </label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700">
            Phone Number <span className="text-red-600">*</span>
          </label>
          <input
            type="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+91 98765 43210"
            className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700"
          />
        </div>

        {(event.participation_mode === "team" || event.participation_mode === "both") && (
          <div>
            <label className="block text-sm font-medium text-slate-700">
              Team Name{" "}
              {event.participation_mode === "team" ? (
                <span className="text-red-600">*</span>
              ) : (
                <span className="text-xs font-normal text-slate-400">(optional)</span>
              )}
            </label>
            <input
              type="text"
              required={event.participation_mode === "team"}
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              placeholder="Enter team name"
              className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700"
            />
          </div>
        )}

        {fields.map((field) => (
          <div key={field.id}>
            <label className="block text-sm font-medium text-slate-700">
              {field.label} {field.is_required && <span className="text-red-600">*</span>}
            </label>
            {field.field_type === "textarea" ? (
              <textarea
                rows={3}
                required={field.is_required}
                placeholder={field.placeholder ?? ""}
                value={answers[field.field_key] ?? ""}
                onChange={(e) =>
                  setAnswers((prev) => ({ ...prev, [field.field_key]: e.target.value }))
                }
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700"
              />
            ) : field.field_type === "dropdown" ? (
              <select
                required={field.is_required}
                value={answers[field.field_key] ?? ""}
                onChange={(e) =>
                  setAnswers((prev) => ({ ...prev, [field.field_key]: e.target.value }))
                }
                className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700"
              >
                <option value="">Select an option</option>
                {(field.options ?? []).map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            ) : field.field_type === "checkbox" ? (
              <label className="mt-1.5 flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={answers[field.field_key] === "Yes"}
                  onChange={(e) =>
                    setAnswers((prev) => ({
                      ...prev,
                      [field.field_key]: e.target.checked ? "Yes" : "",
                    }))
                  }
                  className="h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-700"
                />
                <span>{field.placeholder || "Yes"}</span>
              </label>
            ) : (
              <input
                type={
                  field.field_type === "number"
                    ? "number"
                    : field.field_type === "date"
                    ? "date"
                    : field.field_type === "email"
                    ? "email"
                    : "text"
                }
                required={field.is_required}
                placeholder={field.placeholder ?? ""}
                value={answers[field.field_key] ?? ""}
                onChange={(e) =>
                  setAnswers((prev) => ({ ...prev, [field.field_key]: e.target.value }))
                }
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700"
              />
            )}
          </div>
        ))}

        <label className="flex items-start gap-2 pt-1 text-xs text-slate-600">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-700"
          />
          <span>I confirm that the details submitted are accurate.</span>
        </label>

        <button
          type="submit"
          disabled={loading}
          className="flex w-full items-center justify-center gap-2 rounded-md bg-emerald-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {loading ? "Submitting..." : "Submit Registration"}
        </button>
      </form>
    </div>
  );
}