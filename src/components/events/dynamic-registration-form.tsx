"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { submitRegistrationAction } from "@/lib/actions/registrations";
import {
  buildDynamicRegistrationSchema,
  evaluateFieldCondition,
} from "@/lib/validation/registration";
import { validateUploadFile } from "@/lib/security/file-validation";
import type { ParticipationMode, RegistrationField } from "@/types/database";
import { Alert, Button, Card, Input, Label, Select, Textarea } from "@/components/ui/primitives";

interface TeamOption {
  id: string;
  name: string;
  memberCount: number;
}

export function DynamicRegistrationForm({
  eventId,
  eventTitle,
  participationMode,
  minTeamSize,
  maxTeamSize,
  fields,
  consentStatement,
  confirmationMessage,
  userTeams,
  userId,
}: {
  eventId: string;
  eventTitle: string;
  participationMode: ParticipationMode;
  minTeamSize: number;
  maxTeamSize: number;
  fields: RegistrationField[];
  consentStatement: string | null;
  confirmationMessage: string | null;
  userTeams: TeamOption[];
  userId: string;
}) {
  const router = useRouter();
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [consentAccepted, setConsentAccepted] = useState(!consentStatement);
  const [teamId, setTeamId] = useState<string>(userTeams[0]?.id ?? "");
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submittedResult, setSubmittedResult] = useState<{
    registration_id: string;
    registration_code: string;
    status: string;
  } | null>(null);

  const requireConsent = Boolean(consentStatement);
  const schema = useMemo(
    () => buildDynamicRegistrationSchema(fields, requireConsent),
    [fields, requireConsent]
  );

  function setAnswer(key: string, value: unknown) {
    setAnswers((prev) => ({ ...prev, [key]: value }));
    setFieldErrors((prev) => {
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });
  }

  async function handleFileUpload(field: RegistrationField, file: File | null) {
    if (!file) return;
    const validation = validateUploadFile(file, {
      maxSizeMb: field.validation_rules?.maxFileSizeMb ?? 10,
      allowedMimeTypes: field.validation_rules?.acceptedMimeTypes,
    });
    if (!validation.valid) {
      setFieldErrors((prev) => ({ ...prev, [field.field_key]: validation.error }));
      return;
    }

    setUploadingKey(field.field_key);
    setError(null);
    try {
      const supabase = createClient();
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const path = `${userId}/${eventId}/${Date.now()}-${safeName}`;
      const { error: uploadErr } = await supabase.storage
        .from("campusflow-uploads")
        .upload(path, file, { upsert: false });

      if (uploadErr) {
        setFieldErrors((prev) => ({ ...prev, [field.field_key]: uploadErr.message }));
        return;
      }
      setAnswer(field.field_key, path);
    } catch (err) {
      setFieldErrors((prev) => ({
        ...prev,
        [field.field_key]: err instanceof Error ? err.message : "File upload failed.",
      }));
    } finally {
      setUploadingKey(null);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    if (participationMode === "team" && !teamId) {
      setError("Please select or create a team before registering.");
      return;
    }

    const payload = {
      answers,
      consent_accepted: consentAccepted,
      team_id: teamId || null,
    };

    const parsed = schema.safeParse(payload);
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[1] ? String(issue.path[1]) : String(issue.path[0]);
        if (!errs[key]) errs[key] = issue.message;
      }
      setFieldErrors(errs);
      setError(parsed.error.issues[0]?.message ?? "Please fix the highlighted fields.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitRegistrationAction(eventId, payload);
      if (!res.success || !res.data) {
        setError(res.error ?? "Registration failed.");
        return;
      }
      setSubmittedResult(res.data);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error during registration.");
    } finally {
      setSubmitting(false);
    }
  }

  if (submittedResult) {
    return (
      <Card className="p-6 space-y-4">
        <Alert tone="success" title="Registration Submitted">
          {confirmationMessage || "Your registration has been recorded in the system."}
        </Alert>
        <div className="grid gap-3 sm:grid-cols-3 text-sm">
          <div className="rounded border border-slate-200 p-3">
            <div className="text-xs text-slate-500">Event</div>
            <div className="font-medium text-slate-900">{eventTitle}</div>
          </div>
          <div className="rounded border border-slate-200 p-3">
            <div className="text-xs text-slate-500">Registration Code</div>
            <div className="font-mono font-semibold text-slate-900">
              {submittedResult.registration_code}
            </div>
          </div>
          <div className="rounded border border-slate-200 p-3">
            <div className="text-xs text-slate-500">Status</div>
            <div className="font-medium capitalize text-slate-900">{submittedResult.status}</div>
          </div>
        </div>
        <div className="flex gap-3">
          <Button
            onClick={() => router.push(`/my-events/${submittedResult.registration_id}/pass`)}
          >
            View Registration &amp; QR Pass
          </Button>
          <Button variant="outline" onClick={() => router.push("/my-events")}>
            Go to My Registrations
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {error ? <Alert tone="danger">{error}</Alert> : null}

      {participationMode !== "individual" ? (
        <Card className="p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">Team Participation</h2>
          <p className="text-xs text-slate-500">
            Team size requirement: {minTeamSize} to {maxTeamSize} members.
          </p>
          {userTeams.length > 0 ? (
            <div>
              <Label htmlFor="team_id">Select your team</Label>
              <Select
                id="team_id"
                value={teamId}
                onChange={(e) => setTeamId(e.target.value)}
              >
                {participationMode === "both" ? (
                  <option value="">Register individually</option>
                ) : null}
                {userTeams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.memberCount} members)
                  </option>
                ))}
              </Select>
            </div>
          ) : (
            <Alert tone="warning">
              You are not in a team for this event yet.{" "}
              <a href="/teams" className="font-medium underline">
                Create or join a team
              </a>{" "}
              first{participationMode === "both" ? ", or continue individually." : "."}
            </Alert>
          )}
        </Card>
      ) : null}

      <Card className="p-5 space-y-5">
        <h2 className="text-sm font-semibold text-slate-900">Registration Details</h2>
        {fields.length === 0 ? (
          <p className="text-xs text-slate-500">
            No additional custom fields are required for this event. Confirm below to register.
          </p>
        ) : (
          fields.map((field) => {
            const visible = evaluateFieldCondition(field.conditional_rule, answers);
            if (!visible) return null;
            const errMsg = fieldErrors[field.field_key];
            const val = answers[field.field_key];

            return (
              <div key={field.id} className="space-y-1">
                <Label htmlFor={`field-${field.field_key}`}>
                  {field.label}
                  {field.is_required ? <span className="ml-1 text-red-600">*</span> : null}
                </Label>

                {field.field_type === "textarea" ? (
                  <Textarea
                    id={`field-${field.field_key}`}
                    placeholder={field.placeholder ?? ""}
                    value={String(val ?? "")}
                    onChange={(e) => setAnswer(field.field_key, e.target.value)}
                  />
                ) : field.field_type === "dropdown" ? (
                  <Select
                    id={`field-${field.field_key}`}
                    value={String(val ?? "")}
                    onChange={(e) => setAnswer(field.field_key, e.target.value)}
                  >
                    <option value="">Select an option...</option>
                    {field.options.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </Select>
                ) : field.field_type === "radio" ? (
                  <div className="space-y-1.5 pt-1">
                    {field.options.map((opt) => (
                      <label key={opt} className="flex items-center gap-2 text-sm text-slate-700">
                        <input
                          type="radio"
                          name={`field-${field.field_key}`}
                          value={opt}
                          checked={val === opt}
                          onChange={() => setAnswer(field.field_key, opt)}
                        />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                ) : field.field_type === "checkbox" ? (
                  field.options.length > 0 ? (
                    <div className="space-y-1.5 pt-1">
                      {field.options.map((opt) => {
                        const arr = Array.isArray(val) ? (val as string[]) : [];
                        const checked = arr.includes(opt);
                        return (
                          <label key={opt} className="flex items-center gap-2 text-sm text-slate-700">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                const next = e.target.checked
                                  ? [...arr, opt]
                                  : arr.filter((item) => item !== opt);
                                setAnswer(field.field_key, next);
                              }}
                            />
                            <span>{opt}</span>
                          </label>
                        );
                      })}
                    </div>
                  ) : (
                    <label className="flex items-center gap-2 text-sm text-slate-700 pt-1">
                      <input
                        type="checkbox"
                        checked={Boolean(val)}
                        onChange={(e) => setAnswer(field.field_key, e.target.checked)}
                      />
                      <span>{field.placeholder || "Yes"}</span>
                    </label>
                  )
                ) : field.field_type === "file" ? (
                  <div className="space-y-1">
                    <Input
                      id={`field-${field.field_key}`}
                      type="file"
                      onChange={(e) => handleFileUpload(field, e.target.files?.[0] ?? null)}
                    />
                    {uploadingKey === field.field_key ? (
                      <p className="text-xs text-slate-500">Uploading file...</p>
                    ) : val ? (
                      <p className="text-xs text-emerald-700">File uploaded successfully.</p>
                    ) : null}
                  </div>
                ) : (
                  <Input
                    id={`field-${field.field_key}`}
                    type={
                      field.field_type === "phone"
                        ? "tel"
                        : field.field_type === "number"
                        ? "number"
                        : field.field_type === "date"
                        ? "date"
                        : field.field_type === "email"
                        ? "email"
                        : "text"
                    }
                    placeholder={field.placeholder ?? ""}
                    value={String(val ?? "")}
                    onChange={(e) => setAnswer(field.field_key, e.target.value)}
                  />
                )}

                {field.help_text ? (
                  <p className="text-xs text-slate-500">{field.help_text}</p>
                ) : null}
                {errMsg ? <p className="text-xs text-red-600">{errMsg}</p> : null}
              </div>
            );
          })
        )}

        {consentStatement ? (
          <div className="border-t border-slate-200 pt-4">
            <label className="flex items-start gap-2.5 text-xs text-slate-700">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={consentAccepted}
                onChange={(e) => setConsentAccepted(e.target.checked)}
              />
              <span>{consentStatement}</span>
            </label>
            {fieldErrors.consent_accepted ? (
              <p className="mt-1 text-xs text-red-600">{fieldErrors.consent_accepted}</p>
            ) : null}
          </div>
        ) : null}

        <div className="flex justify-end pt-2">
          <Button type="submit" disabled={submitting || uploadingKey !== null}>
            {submitting ? "Submitting Registration..." : "Submit Registration"}
          </Button>
        </div>
      </Card>
    </form>
  );
}