import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const configured = isSupabaseConfigured();
  if (!configured) {
    return NextResponse.json(
      {
        status: "unconfigured",
        supabase: false,
        database: false,
        message: "Supabase environment variables are not configured.",
      },
      { status: 503 }
    );
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase.from("roles").select("key").limit(1);
    if (error) {
      return NextResponse.json(
        {
          status: "degraded",
          supabase: true,
          database: false,
          message: error.message,
        },
        { status: 503 }
      );
    }

    return NextResponse.json({
      status: "ok",
      supabase: true,
      database: true,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      {
        status: "error",
        supabase: true,
        database: false,
        message: err instanceof Error ? err.message : "Health check failed",
      },
      { status: 500 }
    );
  }
}