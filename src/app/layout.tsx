import type { Metadata } from "next";
import "./globals.css";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "CampusFlow — Universal College Event Management",
  description:
    "Institutional event management platform for academic, technical, cultural, and community events.",
};

async function getActiveBrandAccent(): Promise<string> {
  if (!isSupabaseConfigured()) return "#1d4ed8";
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from("institution_settings")
      .select("brand_accent_color")
      .limit(1)
      .maybeSingle();
    return data?.brand_accent_color ?? "#1d4ed8";
  } catch {
    return "#1d4ed8";
  }
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const accentColor = await getActiveBrandAccent();

  return (
    <html lang="en">
      <body
        style={{ "--brand-accent": accentColor } as React.CSSProperties}
        className="min-h-screen bg-slate-50 text-slate-900"
      >
        {children}
      </body>
    </html>
  );
}