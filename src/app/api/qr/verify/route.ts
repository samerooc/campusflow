import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { canManageEvent, getAuthContext } from "@/lib/auth/permissions";
import { getQrSigningSecret } from "@/lib/env";
import { verifyQrPassToken } from "@/lib/security/qr-token";
import { checkRateLimit } from "@/lib/security/rate-limit";

const bodySchema = z.object({
  token: z.string().min(10),
  eventId: z.string().uuid(),
  sessionId: z.string().uuid().nullable().optional(),
  method: z.enum(["qr", "offline_sync"]).default("qr"),
});

export async function POST(req: NextRequest) {
  const ctx = await getAuthContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = checkRateLimit(`qr-verify:${ctx.userId}`, 60, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Please wait before scanning again." },
      { status: 429 }
    );
  }

  let parsedBody: z.infer<typeof bodySchema>;
  try {
    const json = await req.json();
    parsedBody = bodySchema.parse(json);
  } catch {
    return NextResponse.json({ error: "Invalid QR verification request." }, { status: 400 });
  }

  let secret: string;
  try {
    secret = getQrSigningSecret();
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Server QR configuration error." },
      { status: 500 }
    );
  }

  const verified = verifyQrPassToken(parsedBody.token, secret);
  if (!verified.valid) {
    return NextResponse.json({ error: verified.reason }, { status: 400 });
  }

  if (verified.payload.eventId !== parsedBody.eventId) {
    return NextResponse.json(
      { error: "This QR pass belongs to a different event." },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const { data: ev } = await supabase
    .from("events")
    .select("institution_id, title")
    .eq("id", parsedBody.eventId)
    .single();

  if (
    !ev ||
    !canManageEvent(ctx, parsedBody.eventId, ev.institution_id, [
      "event_admin",
      "event_coordinator",
      "check_in_staff",
    ])
  ) {
    return NextResponse.json(
      { error: "Forbidden: You are not assigned as check-in staff for this event." },
      { status: 403 }
    );
  }

  const { data: reg } = await supabase
    .from("registrations")
    .select("id, event_id, qr_nonce, status, registration_code, participant_name_snapshot")
    .eq("id", verified.payload.regId)
    .eq("event_id", parsedBody.eventId)
    .maybeSingle();

  if (!reg) {
    return NextResponse.json({ error: "Registration record not found." }, { status: 404 });
  }

  if (reg.qr_nonce !== verified.payload.nonce) {
    return NextResponse.json({ error: "QR pass has been revoked or superseded." }, { status: 400 });
  }

  const { data: checkinData, error: checkinError } = await supabase.rpc("record_check_in", {
    p_registration_id: reg.id,
    p_staff_id: ctx.userId,
    p_session_id: parsedBody.sessionId ?? null,
    p_method: parsedBody.method,
  });

  if (checkinError) {
    return NextResponse.json({ error: checkinError.message }, { status: 409 });
  }

  return NextResponse.json({
    success: true,
    data: checkinData,
  });
}