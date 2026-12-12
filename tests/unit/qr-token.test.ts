import { describe, expect, it } from "vitest";
import { signQrPassToken, verifyQrPassToken } from "@/lib/security/qr-token";

const SECRET = "a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6";

describe("QR Pass Cryptographic Signing & Verification", () => {
  it("signs and verifies a valid token without exposing PII", () => {
    const token = signQrPassToken(
      { regId: "reg-123", eventId: "evt-456", nonce: "nonce-789" },
      SECRET
    );
    expect(token.startsWith("CF1.")).toBe(true);
    expect(token).not.toContain("@");
    const res = verifyQrPassToken(token, SECRET);
    expect(res.valid).toBe(true);
    if (res.valid) {
      expect(res.payload.regId).toBe("reg-123");
      expect(res.payload.eventId).toBe("evt-456");
      expect(res.payload.nonce).toBe("nonce-789");
    }
  });

  it("rejects tampered payloads", () => {
    const token = signQrPassToken(
      { regId: "reg-123", eventId: "evt-456", nonce: "nonce-789" },
      SECRET
    );
    const parts = token.split(".");
    const tampered = `${parts[0]}.${parts[1]}x.${parts[2]}`;
    const res = verifyQrPassToken(tampered, SECRET);
    expect(res.valid).toBe(false);
  });

  it("rejects tokens signed with a different secret", () => {
    const token = signQrPassToken(
      { regId: "reg-123", eventId: "evt-456", nonce: "nonce-789" },
      SECRET
    );
    const res = verifyQrPassToken(token, "different-secret-at-least-32-chars-long");
    expect(res.valid).toBe(false);
  });

  it("rejects malformed tokens", () => {
    expect(verifyQrPassToken("invalid-token", SECRET).valid).toBe(false);
    expect(verifyQrPassToken("", SECRET).valid).toBe(false);
  });
});