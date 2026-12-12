import { redirect } from "next/navigation";
import { createClient, getCurrentUserContext } from "@/lib/supabase/server";
import { Navbar } from "@/components/Navbar";
import { MyRegistrationsList } from "@/components/MyRegistrationsList";
import type { RegistrationRecord } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function MyRegistrationsPage() {
  const user = await getCurrentUserContext();
  if (!user) {
    redirect("/login?next=/my-registrations");
  }

  const supabase = await createClient();
  const { data } = await supabase
    .from("registrations")
    .select("*, event:events(id, title, slug, start_at, end_at, venue_name, delivery_mode, allow_cancellation, status)")
    .eq("participant_id", user.userId)
    .order("submitted_at", { ascending: false });

  const registrations = (data as RegistrationRecord[] | null) ?? [];

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar user={user} />
      <main>
        <MyRegistrationsList initialRegistrations={registrations} />
      </main>
    </div>
  );
}