import crypto from "crypto";

export interface QrPassPayload {
  v: 1;
  regId: string;
  eventId: string;
  nonce: string;
  iat: number;
}

function base64UrlEncode(buf: Buffer | string): string {
  const b = typeof buf === "string" ? Buffer.from(buf, "utf8") : buf;
  return b.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlDecode(str: string): string {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  return Buffer.from(padded, "base64").toString("utf8");
}

/**
 * Signs a registration QR payload with HMAC-SHA256.
 * Contains zero PII (no name, email, or phone).
 */
export function signQrPassToken(
  payload: Omit<QrPassPayload, "v" | "iat">,
  secret: string
): string {
  if (!secret || secret.length < 32) {
    throw new Error("QR signing secret must be at least 32 characters.");
  }
  const fullPayload: QrPassPayload = {
    v: 1,
    regId: payload.regId,
    eventId: payload.eventId,
    nonce: payload.nonce,
    iat: Math.floor(Date.now() / 1000),
  };
  const encodedPayload = base64UrlEncode(JSON.stringify(fullPayload));
  const sig = crypto.createHmac("sha256", secret).update(encodedPayload).digest();
  const encodedSig = base64UrlEncode(sig);
  return `CF1.${encodedPayload}.${encodedSig}`;
}

export type VerifyQrResult =
  | { valid: true; payload: QrPassPayload }
  | { valid: false; reason: string };

/**
 * Verifies HMAC-SHA256 signature using constant-time comparison.
 */
export function verifyQrPassToken(token: string, secret: string): VerifyQrResult {
  if (!token || typeof token !== "string") {
    return { valid: false, reason: "Empty or malformed QR token." };
  }
  const parts = token.trim().split(".");
  if (parts.length !== 3 || parts[0] !== "CF1") {
    return { valid: false, reason: "Unrecognized QR pass format." };
  }
  const [, encodedPayload, encodedSig] = parts;
  if (!encodedPayload || !encodedSig) {
    return { valid: false, reason: "Incomplete QR pass token." };
  }

  const expectedSig = base64UrlEncode(
    crypto.createHmac("sha256", secret).update(encodedPayload).digest()
  );

  const a = Buffer.from(encodedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, reason: "Invalid QR signature." };
  }

  try {
    const parsed = JSON.parse(base64UrlDecode(encodedPayload)) as QrPassPayload;
    if (
      parsed.v !== 1 ||
      typeof parsed.regId !== "string" ||
      typeof parsed.eventId !== "string" ||
      typeof parsed.nonce !== "string"
    ) {
      return { valid: false, reason: "Malformed QR payload." };
    }
    return { valid: true, payload: parsed };
  } catch {
    return { valid: false, reason: "Corrupted QR payload." };
  }
}