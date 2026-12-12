import { z } from "zod";
import type { RegistrationField, RegistrationFieldCondition } from "@/types/database";

export function evaluateFieldCondition(
  condition: RegistrationFieldCondition | null | undefined,
  values: Record<string, unknown>
): boolean {
  if (!condition || !condition.dependsOnKey) return true;
  const targetVal = values[condition.dependsOnKey];
  const strVal = targetVal === undefined || targetVal === null ? "" : String(targetVal);

  switch (condition.operator) {
    case "equals":
      return strVal === condition.value;
    case "not_equals":
      return strVal !== condition.value;
    case "contains":
      return strVal.toLowerCase().includes(condition.value.toLowerCase());
    default:
      return true;
  }
}

export function buildDynamicRegistrationSchema(
  fields: RegistrationField[],
  requireConsent: boolean
) {
  const fieldShape: Record<string, z.ZodTypeAny> = {};

  for (const field of fields) {
    let schema: z.ZodTypeAny;
    const rules = field.validation_rules ?? {};

    switch (field.field_type) {
      case "email": {
        let s = z.string().trim().email(`${field.label} must be a valid email address`);
        if (!field.is_required) {
          schema = s.or(z.literal("")).optional();
        } else {
          schema = s;
        }
        break;
      }
      case "number": {
        let n = z.coerce.number({ invalid_type_error: `${field.label} must be a number` });
        if (typeof rules.min === "number") n = n.min(rules.min);
        if (typeof rules.max === "number") n = n.max(rules.max);
        schema = field.is_required ? n : n.optional().or(z.literal(""));
        break;
      }
      case "checkbox": {
        if (field.options && field.options.length > 0) {
          const arr = z.array(z.string());
          schema = field.is_required
            ? arr.min(1, `${field.label} requires at least one selection`)
            : arr.optional();
        } else {
          schema = field.is_required
            ? z.literal(true, { errorMap: () => ({ message: `${field.label} is required` }) })
            : z.boolean().optional();
        }
        break;
      }
      case "phone": {
        const phoneRegex = /^[+]?[\d\s()-]{7,20}$/;
        const s = z
          .string()
          .trim()
          .regex(phoneRegex, `${field.label} must be a valid phone number`);
        schema = field.is_required ? s : s.or(z.literal("")).optional();
        break;
      }
      case "dropdown":
      case "radio": {
        let s = z.string().trim();
        if (field.is_required) {
          s = s.min(1, `${field.label} is required`);
        }
        if (field.options.length > 0) {
          schema = s.refine(
            (val) => (!field.is_required && val === "") || field.options.includes(val),
            { message: `${field.label} contains an invalid selection` }
          );
        } else {
          schema = field.is_required ? s : s.optional();
        }
        break;
      }
      default: {
        let s = z.string().trim();
        if (field.is_required) {
          s = s.min(1, `${field.label} is required`);
        }
        if (typeof rules.minLength === "number") {
          s = s.min(rules.minLength, `${field.label} must be at least ${rules.minLength} characters`);
        }
        if (typeof rules.maxLength === "number") {
          s = s.max(rules.maxLength, `${field.label} must be at most ${rules.maxLength} characters`);
        }
        if (rules.pattern) {
          try {
            const re = new RegExp(rules.pattern);
            s = s.regex(re, `${field.label} format is invalid`);
          } catch {
            // Ignore invalid admin-entered regex safely
          }
        }
        schema = field.is_required ? s : s.or(z.literal("")).optional();
        break;
      }
    }

    // Conditional fields are validated dynamically in superRefine
    fieldShape[field.field_key] = field.conditional_rule ? z.any().optional() : schema;
  }

  return z
    .object({
      answers: z.object(fieldShape),
      consent_accepted: requireConsent
        ? z.literal(true, {
            errorMap: () => ({ message: "You must accept the consent statement to register" }),
          })
        : z.boolean().default(true),
      team_id: z.string().uuid().nullable().optional(),
    })
    .superRefine((data, ctx) => {
      for (const field of fields) {
        if (!field.conditional_rule) continue;
        const visible = evaluateFieldCondition(field.conditional_rule, data.answers);
        if (visible && field.is_required) {
          const val = data.answers[field.field_key];
          if (val === undefined || val === null || String(val).trim() === "") {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ["answers", field.field_key],
              message: `${field.label} is required`,
            });
          }
        }
      }
    });
}