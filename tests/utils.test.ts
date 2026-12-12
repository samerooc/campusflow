import { describe, expect, it } from "vitest";
import { isValidHttpUrl, slugify, toDatetimeLocalValue } from "@/lib/utils";

describe("CampusFlow utils", () => {
  it("slugifies strings cleanly", () => {
    expect(slugify("Annual Tech Symposium 2026!")).toBe("annual-tech-symposium-2026");
    expect(slugify("   ")).toBe("item");
  });

  it("validates http and https URLs", () => {
    expect(isValidHttpUrl("")).toBe(true);
    expect(isValidHttpUrl("https://example.com/banner.png")).toBe(true);
    expect(isValidHttpUrl("http://localhost:3000/img.jpg")).toBe(true);
    expect(isValidHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isValidHttpUrl("not-a-url")).toBe(false);
  });

  it("formats datetime-local strings safely", () => {
    expect(toDatetimeLocalValue(null)).toBe("");
    expect(toDatetimeLocalValue("invalid-date")).toBe("");
    const formatted = toDatetimeLocalValue("2026-12-25T10:30:00.000Z");
    expect(formatted).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  });
});