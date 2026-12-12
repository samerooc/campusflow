"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Check, Eye, Search, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { EventRecord, RegistrationRecord } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";
import { RegistrationStatusBadge } from "@/components/StatusBadge";

interface RegistrationsManagerProps {
  title: string;
  subtitle: string;
  initialRegistrations: RegistrationRecord[];
  events?: EventRecord[];
  showEventFilter?: boolean;
}

export function RegistrationsManager({
  title,
  subtitle,
  initialRegistrations,
  events = [],
  showEventFilter = false,
}: RegistrationsManagerProps) {
  const router = useRouter();
  const [registrations, setRegistrations] = useState(initialRegistrations);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [eventFilter, setEventFilter] = useState("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedReg, setSelectedReg] = useState<RegistrationRecord | null>(null);
  const [rejectTarget, setRejectTarget] = useState<RegistrationRecord | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return registrations.filter((reg) => {
      if (q) {
        const hay = `${reg.participant_name_snapshot} ${reg.participant_email_snapshot} ${reg.registration_code} ${reg.event?.title ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (statusFilter !== "all" && reg.status !== statusFilter) return false;
      if (showEventFilter && eventFilter !== "all" && reg.event_id !== eventFilter) return false;
      return true;
    });
  }, [registrations, search, statusFilter, eventFilter, showEventFilter]);

  async function handleDecision(
    reg: RegistrationRecord,
    decision: "approved" | "rejected",
    reason?: string
  ) {
    setBusyId(reg.id);
    setError(null);

    const supabase = createClient();
    const { error: rpcError } = await supabase.rpc("review_registration", {
      p_registration_id: reg.id,
      p_decision: decision,
      p_rejection_reason: reason?.trim() || null,
    });

    if (rpcError) {
      setError(rpcError.message);
      setBusyId(null);
      return;
    }

    setRegistrations((prev) =>
      prev.map((item) =>
        item.id === reg.id
          ? {
              ...item,
              status: decision,
              rejection_reason: decision === "rejected" ? reason?.trim() || null : null,
            }
          : item
      )
    );
    setBusyId(null);
    setRejectTarget(null);
    setRejectionReason("");
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
        <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Search & Filters */}
      <div className={`grid grid-cols-1 gap-3 ${showEventFilter ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
        <div className="relative">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search participant name, email, or code..."
            className="w-full rounded-md border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by status"
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700"
        >
          <option value="all">All statuses</option>
          <option value="pending">Pending Review</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="cancelled">Cancelled</option>
        </select>

        {showEventFilter && (
          <select
            value={eventFilter}
            onChange={(e) => setEventFilter(e.target.value)}
            aria-label="Filter by event"
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700"
          >
            <option value="all">All events</option>
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <p className="text-sm font-medium text-slate-900">
            {registrations.length === 0
              ? "No registrations submitted yet"
              : "No registrations match your filters"}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {registrations.length === 0
              ? "Registrations will appear here once participants sign up for your events."
              : "Try clearing your search or changing the status filter."}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase tracking-wider text-slate-500">
                <th className="px-4 py-3">Participant</th>
                {showEventFilter && <th className="px-4 py-3">Event</th>}
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Submitted</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((reg) => (
                <tr key={reg.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3.5">
                    <p className="font-medium text-slate-900">{reg.participant_name_snapshot}</p>
                    <p className="text-xs text-slate-500">{reg.participant_email_snapshot}</p>
                    {reg.team?.name && (
                      <p className="text-xs text-emerald-700">Team: {reg.team.name}</p>
                    )}
                  </td>
                  {showEventFilter && (
                    <td className="px-4 py-3.5 text-xs text-slate-700">
                      {reg.event ? (
                        <Link
                          href={`/organizer/events/${reg.event_id}/registrations`}
                          className="font-medium hover:text-emerald-700 hover:underline"
                        >
                          {reg.event.title}
                        </Link>
                      ) : (
                        "—"
                      )}
                    </td>
                  )}
                  <td className="px-4 py-3.5 font-mono text-xs text-slate-700">
                    {reg.registration_code}
                  </td>
                  <td className="px-4 py-3.5 text-xs text-slate-500">
                    {formatDateTime(reg.submitted_at)}
                  </td>
                  <td className="px-4 py-3.5">
                    <RegistrationStatusBadge status={reg.status} />
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedReg(reg)}
                        className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
                        title="View submission details"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>

                      {reg.status !== "cancelled" && (
                        <>
                          {reg.status !== "approved" && (
                            <button
                              type="button"
                              disabled={busyId === reg.id}
                              onClick={() => handleDecision(reg, "approved")}
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
                            >
                              <Check className="h-3.5 w-3.5" />
                              Approve
                            </button>
                          )}
                          {reg.status !== "rejected" && (
                            <button
                              type="button"
                              disabled={busyId === reg.id}
                              onClick={() => {
                                setRejectTarget(reg);
                                setRejectionReason("");
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                            >
                              <X className="h-3.5 w-3.5" />
                              Reject
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Details Modal */}
      {selectedReg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white p-6 shadow-lg">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {selectedReg.participant_name_snapshot}
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedReg.participant_email_snapshot} ·{" "}
                  <span className="font-mono">{selectedReg.registration_code}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReg(null)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2 rounded-md border border-slate-200 bg-slate-50 p-4 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Status</span>
                <RegistrationStatusBadge status={selectedReg.status} />
              </div>
              {selectedReg.team?.name && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Team</span>
                  <span className="font-medium text-slate-900">{selectedReg.team.name}</span>
                </div>
              )}
              {(selectedReg.answers ?? []).map((ans) => (
                <div key={ans.id} className="border-t border-slate-200 pt-2">
                  <p className="text-xs font-medium text-slate-500">
                    {ans.field_label_snapshot}
                  </p>
                  <p className="mt-0.5 text-sm text-slate-900">{ans.value_text || "—"}</p>
                </div>
              ))}
              {selectedReg.rejection_reason && (
                <div className="border-t border-slate-200 pt-2 text-xs text-red-700">
                  Rejection reason: {selectedReg.rejection_reason}
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedReg(null)}
                className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Confirmation Modal */}
      {rejectTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 shadow-lg">
            <h3 className="text-base font-semibold text-slate-900">Reject Registration</h3>
            <p className="mt-1 text-sm text-slate-600">
              Are you sure you want to reject{" "}
              <span className="font-medium text-slate-900">
                {rejectTarget.participant_name_snapshot}
              </span>
              ?
            </p>
            <div className="mt-4">
              <label className="block text-xs font-medium text-slate-700">
                Reason <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <textarea
                rows={3}
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                placeholder="Provide a brief reason for the participant..."
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
              />
            </div>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                disabled={busyId === rejectTarget.id}
                onClick={() => setRejectTarget(null)}
                className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === rejectTarget.id}
                onClick={() => handleDecision(rejectTarget, "rejected", rejectionReason)}
                className="rounded-md bg-red-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
              >
                {busyId === rejectTarget.id ? "Rejecting..." : "Confirm Reject"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}