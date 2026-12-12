"use client";

import React, { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { saveRegistrationFormAction } from "@/lib/actions/events";
import type { FieldType, RegistrationField } from "@/types/database";
import { Alert, Button, Card, Input, Label, Select, Textarea } from "@/components/ui/primitives";

type DraftField = Omit<RegistrationField, "id" | "form_id">;

const FIELD_TYPES: Array<{ value: FieldType; label: string }> = [
  { value: "text", label: "Short Text" },
  { value: "textarea", label: "Long Text" },
  { value: "email", label: "Email" },
  { value: "phone", label: "Phone Number" },
  { value: "number", label: "Number" },
  { value: "dropdown", label: "Dropdown Select" },
  { value: "radio", label: "Radio Choice" },
  { value: "checkbox", label: "Checkboxes" },
  { value: "date", label: "Date" },
  { value: "file", label: "File Upload" },
];

export function FormBuilder({
  eventId,
  initialConsent,
  initialConfirmation,
  initialFields,
  onSaved,
}: {
  eventId: string;
  initialConsent: string;
  initialConfirmation: string;
  initialFields: DraftField[];
  onSaved?: () => void;
}) {
  const [consent, setConsent] = useState(initialConsent);
  const [confirmation, setConfirmation] = useState(initialConfirmation);
  const [fields, setFields] = useState<DraftField[]>(initialFields);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "danger"; text: string } | null>(null);

  function addField() {
    const idx = fields.length + 1;
    setFields((prev) => [
      ...prev,
      {
        field_key: `field_${idx}`,
        label: `Question ${idx}`,
        field_type: "text",
        placeholder: "",
        help_text: "",
        is_required: false,
        is_team_field: false,
        options: [],
        validation_rules: {},
        conditional_rule: null,
        sort_order: idx - 1,
      },
    ]);
  }

  function updateField(index: number, patch: Partial<DraftField>) {
    setFields((prev) => prev.map((f, i) => (i === index ? { ...f, ...patch } : f)));
  }

  function moveField(index: number, dir: -1 | 1) {
    const target = index + dir;
    if (target < 0 || target >= fields.length) return;
    setFields((prev) => {
      const next = [...prev];
      const temp = next[index]!;
      next[index] = next[target]!;
      next[target] = temp;
      return next.map((f, idx) => ({ ...f, sort_order: idx }));
    });
  }

  function removeField(index: number) {
    setFields((prev) =>
      prev.filter((_, i) => i !== index).map((f, idx) => ({ ...f, sort_order: idx }))
    );
  }

  async function handleSave() {
    setSaving(true);
    setMessage(null);
    try {
      const sanitized = fields.map((f, idx) => ({
        ...f,
        field_key:
          f.field_key
            .toLowerCase()
            .replace(/[^a-z0-9_]/g, "_")
            .replace(/^_+|_+$/g, "") || `field_${idx + 1}`,
        sort_order: idx,
      }));
      const res = await saveRegistrationFormAction(eventId, {
        consent_statement: consent,
        confirmation_message: confirmation,
        fields: sanitized,
      });
      if (!res.success) {
        setMessage({ tone: "danger", text: res.error ?? "Failed to save form." });
        return;
      }
      setMessage({ tone: "success", text: "Registration form schema saved." });
      onSaved?.();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      {message ? <Alert tone={message.tone}>{message.text}</Alert> : null}

      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Custom Registration Fields</h3>
          <p className="text-xs text-slate-500">
            Define dynamic fields rendered on the participant registration form.
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={addField}>
          <Plus className="h-3.5 w-3.5" />
          Add Field
        </Button>
      </div>

      {fields.length === 0 ? (
        <Card className="p-6 text-center text-xs text-slate-500">
          No custom fields added yet. Click &ldquo;Add Field&rdquo; to build your registration form.
        </Card>
      ) : (
        <div className="space-y-3">
          {fields.map((field, index) => (
            <Card key={index} className="p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="text-xs font-semibold text-slate-700">
                  Field #{index + 1}
                </span>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => moveField(index, -1)}
                    disabled={index === 0}
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => moveField(index, 1)}
                    disabled={index === fields.length - 1}
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => removeField(index)}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-red-600" />
                  </Button>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <Label>Label</Label>
                  <Input
                    value={field.label}
                    onChange={(e) => updateField(index, { label: e.target.value })}
                  />
                </div>
                <div>
                  <Label>Field Key (snake_case)</Label>
                  <Input
                    value={field.field_key}
                    onChange={(e) => updateField(index, { field_key: e.target.value })}
                  />
                </div>
                <div>
                  <Label>Type</Label>
                  <Select
                    value={field.field_type}
                    onChange={(e) =>
                      updateField(index, { field_type: e.target.value as FieldType })
                    }
                  >
                    {FIELD_TYPES.map((ft) => (
                      <option key={ft.value} value={ft.value}>
                        {ft.label}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              {["dropdown", "radio", "checkbox"].includes(field.field_type) ? (
                <div>
                  <Label>Options (comma-separated)</Label>
                  <Input
                    value={field.options.join(", ")}
                    onChange={(e) =>
                      updateField(index, {
                        options: e.target.value
                          .split(",")
                          .map((s) => s.trim())
                          .filter(Boolean),
                      })
                    }
                    placeholder="Option A, Option B, Option C"
                  />
                </div>
              ) : null}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Placeholder / Helper Text</Label>
                  <Input
                    value={field.placeholder ?? ""}
                    onChange={(e) => updateField(index, { placeholder: e.target.value })}
                  />
                </div>
                <div className="flex items-end gap-4 pb-1.5">
                  <label className="flex items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={field.is_required}
                      onChange={(e) => updateField(index, { is_required: e.target.checked })}
                    />
                    Required field
                  </label>
                  <label className="flex items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={field.is_team_field}
                      onChange={(e) => updateField(index, { is_team_field: e.target.checked })}
                    />
                    Team question
                  </label>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Card className="p-4 space-y-3">
        <div>
          <Label>Consent Statement</Label>
          <Textarea value={consent} onChange={(e) => setConsent(e.target.value)} />
        </div>
        <div>
          <Label>Confirmation Message</Label>
          <Textarea value={confirmation} onChange={(e) => setConfirmation(e.target.value)} />
        </div>
      </Card>

      <div className="flex justify-end">
        <Button type="button" onClick={handleSave} disabled={saving}>
          {saving ? "Saving Form..." : "Save Registration Form"}
        </Button>
      </div>
    </div>
  );
}