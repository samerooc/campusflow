import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { canManageEvent, getAuthContext } from "@/lib/auth/permissions";
import { buildCsv } from "@/lib/security/csv";

export async function GET(req: NextRequest) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const eventId = req.nextUrl.searchParams.get("eventId");
  if (!eventId) {
    return NextResponse.json({ error: "eventId is required." }, { status: 400 });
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

  const { data: attendance } = await supabase
    .from("attendance_records")
    .select("checked_in_at, check_in_method, status, registrations!inner(registration_code, participant_name_snapshot, participant_email_snapshot)")
    .eq("event_id", eventId)
    .order("checked_in_at", { ascending: false });

  const csv = buildCsv(
    ["Registration Code", "Participant Name", "Email", "Check-in Method", "Status", "Checked In At"],
    (attendance ?? []).map((a) => {
      const reg = a.registrations as unknown as {
        registration_code: string;
        participant_name_snapshot: string;
        participant_email_snapshot: string;
      };
      return [
        reg.registration_code,
        reg.participant_name_snapshot,
        reg.participant_email_snapshot,
        a.check_in_method,
        a.status,
        a.checked_in_at,
      ];
    })
  );

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="attendance-${ev.slug}.csv"`,
    },
  });
}