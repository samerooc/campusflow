"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Calendar, ExternalLink, MapPin, Ticket } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { RegistrationRecord } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";
import { RegistrationStatusBadge } from "@/components/StatusBadge";
import { ConfirmDialog } from "@/components/ConfirmDialog";

export function MyRegistrationsList({
  initialRegistrations,
}: {
  initialRegistrations: RegistrationRecord[];
}) {
  const router = useRouter();
  const [registrations, setRegistrations] = useState(initialRegistrations);
  const [cancelTarget, setCancelTarget] = useState<RegistrationRecord | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleConfirmCancel() {
    if (!cancelTarget) return;
    setCancelling(true);
    setError(null);

    const supabase = createClient();
    const { error: updateError } = await supabase
      .from("registrations")
      .update({
        status: "cancelled",
        cancelled_at: new Date().toISOString(),
      })
      .eq("id", cancelTarget.id);

    if (updateError) {
      setError(updateError.message);
      setCancelling(false);
      return;
    }

    setRegistrations((prev) =>
      prev.map((r) => (r.id === cancelTarget.id ? { ...r, status: "cancelled" } : r))
    );
    setCancelling(false);
    setCancelTarget(null);
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-2 border-b border-slate-200 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            My Registrations
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Track your event applications, confirmation codes, and organizer approval status.
          </p>
        </div>
        <Link
          href="/"
          className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Browse Events
        </Link>
      </div>

      {error && (
        <div className="mt-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {registrations.length === 0 ? (
        <div className="mt-8 rounded-lg border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <Ticket className="mx-auto h-10 w-10 text-slate-400" />
          <h2 className="mt-3 text-base font-semibold text-slate-900">No registrations yet</h2>
          <p className="mt-1 text-sm text-slate-500">
            Explore upcoming campus events and register to see your status here.
          </p>
          <Link
            href="/"
            className="mt-5 inline-block rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800"
          >
            Browse Events
          </Link>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {registrations.map((reg) => (
            <div
              key={reg.id}
              className="rounded-lg border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <RegistrationStatusBadge status={reg.status} />
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-700">
                      {reg.registration_code}
                    </span>
                  </div>

                  <h2 className="text-lg font-semibold text-slate-900">
                    {reg.event?.title ?? "Event"}
                  </h2>

                  <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-500">
                    {reg.event?.start_at && (
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-slate-400" />
                        {formatDateTime(reg.event.start_at)}
                      </span>
                    )}
                    {reg.event && (
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-slate-400" />
                        {reg.event.delivery_mode === "online"
                          ? "Online"
                          : reg.event.venue_name || "Venue TBA"}
                      </span>
                    )}
                  </div>

                  {reg.status === "rejected" && reg.rejection_reason && (
                    <p className="mt-2 rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-700">
                      Organizer note: {reg.rejection_reason}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {reg.event?.slug && (
                    <Link
                      href={`/events/${reg.event.slug}`}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Event Details
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                  )}
                  {(reg.status === "pending" || reg.status === "approved") &&
                    reg.event?.allow_cancellation !== false && (
                      <button
                        type="button"
                        onClick={() => setCancelTarget(reg)}
                        className="rounded-md border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                      >
                        Cancel
                      </button>
                    )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel registration?"
        description={`Are you sure you want to cancel your registration (${cancelTarget?.registration_code}) for "${cancelTarget?.event?.title}"?`}
        confirmLabel="Cancel Registration"
        loading={cancelling}
        onConfirm={handleConfirmCancel}
        onCancel={() => setCancelTarget(null)}
      />
    </div>
  );
}