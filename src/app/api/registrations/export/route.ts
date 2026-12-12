import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { canManageEvent, getAuthContext } from "@/lib/auth/permissions";
import { buildCsv } from "@/lib/security/csv";
import { checkRateLimit } from "@/lib/security/rate-limit";

export async function GET(req: NextRequest) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const rl = checkRateLimit(`export:${ctx.userId}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many export requests." }, { status: 429 });
  }

  const eventId = req.nextUrl.searchParams.get("eventId");
  if (!eventId) {
    return NextResponse.json({ error: "eventId query parameter is required." }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: ev } = await supabase
    .from("events")
    .select("id, slug, institution_id")
    .eq("id", eventId)
    .single();

  if (
    !ev ||
    !canManageEvent(ctx, ev.id, ev.institution_id, [
      "event_admin",
      "event_coordinator",
      "registration_manager",
    ])
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { data: regs, error } = await supabase
    .from("registrations")
    .select("registration_code, participant_name_snapshot, participant_email_snapshot, status, submitted_at, reviewed_at")
    .eq("event_id", eventId)
    .order("submitted_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const csv = buildCsv(
    ["Registration Code", "Participant Name", "Email", "Status", "Submitted At", "Reviewed At"],
    (regs ?? []).map((r) => [
      r.registration_code,
      r.participant_name_snapshot,
      r.participant_email_snapshot,
      r.status,
      r.submitted_at,
      r.reviewed_at ?? "",
    ])
  );

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="registrations-${ev.slug}.csv"`,
    },
  });
}