"use client";

import React, { useMemo, useState } from "react";
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table";
import { Download } from "lucide-react";
import {
  reviewRegistrationAction,
  updateRegistrationNotesAction,
} from "@/lib/actions/registrations";
import { formatDateTime } from "@/lib/utils";
import { Alert, Badge, Button, Card, Input, Select, Textarea } from "@/components/ui/primitives";

export interface RegistrationRow {
  id: string;
  event_id: string;
  event_title: string;
  registration_code: string;
  participant_name_snapshot: string;
  participant_email_snapshot: string;
  status: string;
  internal_notes: string | null;
  submitted_at: string;
  answers: Array<{ field_label_snapshot: string; value_text: string | null }>;
}

export function RegistrationsTable({
  rows: initialRows,
  events,
}: {
  rows: RegistrationRow[];
  events: Array<{ id: string; title: string }>;
}) {
  const [rows, setRows] = useState(initialRows);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [eventFilter, setEventFilter] = useState("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeRow, setActiveRow] = useState<RegistrationRow | null>(null);
  const [notesDraft, setNotesDraft] = useState("");
  const [feedback, setFeedback] = useState<{ tone: "success" | "danger"; text: string } | null>(
    null
  );
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (eventFilter !== "all" && r.event_id !== eventFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hit =
          r.participant_name_snapshot.toLowerCase().includes(q) ||
          r.participant_email_snapshot.toLowerCase().includes(q) ||
          r.registration_code.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [rows, statusFilter, eventFilter, search]);

  async function handleDecision(id: string, decision: "approved" | "rejected" | "waitlisted") {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await reviewRegistrationAction(id, decision);
      if (!res.success) {
        setFeedback({ tone: "danger", text: res.error ?? "Action failed." });
        return;
      }
      setRows((prev) => prev.map((r) => (r.id === id ? { ...r, status: decision } : r)));
      setFeedback({ tone: "success", text: `Registration updated to ${decision}.` });
    } finally {
      setBusy(false);
    }
  }

  async function handleBulk(decision: "approved" | "rejected") {
    if (selectedIds.length === 0) return;
    if (!window.confirm(`Apply '${decision}' to ${selectedIds.length} selected registrations?`)) {
      return;
    }
    setBusy(true);
    setFeedback(null);
    let successCount = 0;
    for (const id of selectedIds) {
      const res = await reviewRegistrationAction(id, decision);
      if (res.success) {
        successCount++;
        setRows((prev) => prev.map((r) => (r.id === id ? { ...r, status: decision } : r)));
      }
    }
    setSelectedIds([]);
    setBusy(false);
    setFeedback({ tone: "success", text: `Updated ${successCount} registrations.` });
  }

  async function handleSaveNotes() {
    if (!activeRow) return;
    setBusy(true);
    const res = await updateRegistrationNotesAction(activeRow.id, notesDraft);
    setBusy(false);
    if (!res.success) {
      setFeedback({ tone: "danger", text: res.error ?? "Failed to save notes." });
      return;
    }
    setRows((prev) =>
      prev.map((r) => (r.id === activeRow.id ? { ...r, internal_notes: notesDraft } : r))
    );
    setActiveRow({ ...activeRow, internal_notes: notesDraft });
    setFeedback({ tone: "success", text: "Internal notes saved." });
  }

  const columns: ColumnDef<RegistrationRow>[] = [
    {
      id: "select",
      header: () => (
        <input
          type="checkbox"
          checked={filtered.length > 0 && selectedIds.length === filtered.length}
          onChange={(e) =>
            setSelectedIds(e.target.checked ? filtered.map((r) => r.id) : [])
          }
        />
      ),
      cell: ({ row }) => (
        <input
          type="checkbox"
          checked={selectedIds.includes(row.original.id)}
          onChange={(e) =>
            setSelectedIds((prev) =>
              e.target.checked
                ? [...prev, row.original.id]
                : prev.filter((id) => id !== row.original.id)
            )
          }
        />
      ),
    },
    {
      accessorKey: "registration_code",
      header: "Code",
      cell: ({ row }) => (
        <span className="font-mono text-xs font-semibold">
          {row.original.registration_code}
        </span>
      ),
    },
    {
      accessorKey: "participant_name_snapshot",
      header: "Participant",
      cell: ({ row }) => (
        <div>
          <div className="font-medium text-slate-900">
            {row.original.participant_name_snapshot}
          </div>
          <div className="text-xs text-slate-500">{row.original.participant_email_snapshot}</div>
        </div>
      ),
    },
    {
      accessorKey: "event_title",
      header: "Event",
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => (
        <Badge
          tone={
            row.original.status === "approved"
              ? "success"
              : row.original.status === "rejected"
              ? "danger"
              : row.original.status === "waitlisted"
              ? "warning"
              : "neutral"
          }
        >
          {row.original.status}
        </Badge>
      ),
    },
    {
      accessorKey: "submitted_at",
      header: "Submitted",
      cell: ({ row }) => (
        <span className="text-xs text-slate-500">
          {formatDateTime(row.original.submitted_at)}
        </span>
      ),
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => (
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setActiveRow(row.original);
              setNotesDraft(row.original.internal_notes ?? "");
            }}
          >
            Inspect
          </Button>
          {row.original.status !== "approved" ? (
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={busy}
              onClick={() => handleDecision(row.original.id, "approved")}
            >
              Approve
            </Button>
          ) : null}
          {row.original.status !== "rejected" ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => handleDecision(row.original.id, "rejected")}
            >
              Reject
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  const table = useReactTable({
    data: filtered,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

  const exportEventId = eventFilter !== "all" ? eventFilter : events[0]?.id;

  return (
    <div className="space-y-4">
      {feedback ? <Alert tone={feedback.tone}>{feedback.text}</Alert> : null}

      <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            placeholder="Search name, email, or code..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-60"
          />
          <Select
            value={eventFilter}
            onChange={(e) => setEventFilter(e.target.value)}
            className="w-48"
          >
            <option value="all">All Events</option>
            {events.map((e) => (
              <option key={e.id} value={e.id}>
                {e.title}
              </option>
            ))}
          </Select>
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-40"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="waitlisted">Waitlisted</option>
            <option value="rejected">Rejected</option>
            <option value="cancelled">Cancelled</option>
          </Select>
        </div>

        <div className="flex items-center gap-2">
          {selectedIds.length > 0 ? (
            <>
              <Button size="sm" onClick={() => handleBulk("approved")} disabled={busy}>
                Approve ({selectedIds.length})
              </Button>
              <Button
                size="sm"
                variant="danger"
                onClick={() => handleBulk("rejected")}
                disabled={busy}
              >
                Reject ({selectedIds.length})
              </Button>
            </>
          ) : null}
          {exportEventId ? (
            <a href={`/api/registrations/export?eventId=${exportEventId}`}>
              <Button variant="outline" size="sm">
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </Button>
            </a>
          ) : null}
        </div>
      </Card>

      <Card className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((header) => (
                  <th key={header.id} className="px-4 py-3">
                    {flexRender(header.column.columnDef.header, header.getContext())}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-slate-200">
            {table.getRowModel().rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-8 text-center text-xs text-slate-500">
                  No registrations match the current filters.
                </td>
              </tr>
            ) : (
              table.getRowModel().rows.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50">
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="px-4 py-3">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>

      {activeRow ? (
        <Card className="p-5 space-y-4 border-slate-300">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                {activeRow.participant_name_snapshot} ({activeRow.registration_code})
              </h3>
              <p className="text-xs text-slate-500">{activeRow.participant_email_snapshot}</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setActiveRow(null)}>
              Close
            </Button>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                Submitted Form Responses
              </h4>
              {activeRow.answers.length === 0 ? (
                <p className="text-xs text-slate-500">No custom answers.</p>
              ) : (
                <dl className="space-y-2 text-xs">
                  {activeRow.answers.map((a, i) => (
                    <div key={i}>
                      <dt className="font-medium text-slate-500">{a.field_label_snapshot}</dt>
                      <dd className="text-slate-900">{a.value_text || "—"}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Internal Organizer Notes (Private)
              </h4>
              <Textarea
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                placeholder="Add internal review notes..."
              />
              <Button size="sm" onClick={handleSaveNotes} disabled={busy}>
                Save Notes
              </Button>
            </div>
          </div>
        </Card>
      ) : null}
    </div>
  );
}