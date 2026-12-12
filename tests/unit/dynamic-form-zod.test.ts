import { describe, expect, it } from "vitest";
import { buildDynamicRegistrationSchema } from "@/lib/validation/registration";
import type { RegistrationField } from "@/types/database";

const sampleFields: RegistrationField[] = [
  {
    id: "f1",
    form_id: "form1",
    field_key: "department",
    label: "Department",
    field_type: "dropdown",
    placeholder: null,
    help_text: null,
    is_required: true,
    is_team_field: false,
    options: ["CSE", "ECE"],
    validation_rules: {},
    conditional_rule: null,
    sort_order: 0,
  },
  {
    id: "f2",
    form_id: "form1",
    field_key: "github_url",
    label: "GitHub URL",
    field_type: "text",
    placeholder: null,
    help_text: null,
    is_required: true,
    is_team_field: false,
    options: [],
    validation_rules: {},
    conditional_rule: { dependsOnKey: "department", operator: "equals", value: "CSE" },
    sort_order: 1,
  },
];

describe("Dynamic Registration Form Schema Builder", () => {
  it("enforces required fields, dropdown options, and consent", () => {
    const schema = buildDynamicRegistrationSchema(sampleFields, true);
    const bad = schema.safeParse({
      answers: { department: "INVALID" },
      consent_accepted: false,
    });
    expect(bad.success).toBe(false);
  });

  it("enforces conditional required fields only when condition matches", () => {
    const schema = buildDynamicRegistrationSchema(sampleFields, true);
    // ECE does not require github_url
    const eceOk = schema.safeParse({
      answers: { department: "ECE" },
      consent_accepted: true,
    });
    expect(eceOk.success).toBe(true);

    // CSE requires github_url
    const cseMissing = schema.safeParse({
      answers: { department: "CSE" },
      consent_accepted: true,
    });
    expect(cseMissing.success).toBe(false);

    const cseOk = schema.safeParse({
      answers: { department: "CSE", github_url: "https://github.com/example" },
      consent_accepted: true,
    });
    expect(cseOk.success).toBe(true);
  });
});