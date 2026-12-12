import { describe, expect, it } from "vitest";
import { buildCsv, sanitizeCsvCell } from "@/lib/security/csv";

describe("CSV Formula Injection Protection", () => {
  it("neutralizes cells starting with =, +, -, @", () => {
    expect(sanitizeCsvCell("=CMD()")).toBe("'=CMD()");
    expect(sanitizeCsvCell("+1+1")).toBe("'+1+1");
    expect(sanitizeCsvCell("-10")).toBe("'-10");
    expect(sanitizeCsvCell("@SUM(A1)")).toBe("'@SUM(A1)");
  });

  it("quotes cells containing commas or newlines", () => {
    expect(sanitizeCsvCell('Hello, "World"')).toBe('"Hello, ""World"""');
    const csv = buildCsv(["Name", "Note"], [["Alice", "=1+1"]]);
    expect(csv).toBe("Name,Note\r\nAlice,'=1+1");
  });
});