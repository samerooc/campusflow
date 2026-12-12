import { describe, expect, it } from "vitest";
import { checkRateLimit, clearRateLimitBuckets } from "@/lib/security/rate-limit";

describe("Rate Limiter", () => {
  it("blocks requests exceeding maxRequests within window", () => {
    clearRateLimitBuckets();
    expect(checkRateLimit("user:1", 2, 10_000).allowed).toBe(true);
    expect(checkRateLimit("user:1", 2, 10_000).allowed).toBe(true);
    expect(checkRateLimit("user:1", 2, 10_000).allowed).toBe(false);
  });
});