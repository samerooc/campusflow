"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  Edit3,
  Eye,
  Globe,
  PlusCircle,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { EventCategory, EventRecord } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";
import { EventStatusBadge } from "@/components/StatusBadge";
import { ConfirmDialog } from "@/components/ConfirmDialog";

interface OrganizerEventsTableProps {
  initialEvents: (EventRecord & { registration_count: number })[];
  categories: EventCategory[];
}

export function OrganizerEventsTable({
  initialEvents,
  categories,
}: OrganizerEventsTableProps) {
  const router = useRouter();
  const [events, setEvents] = useState(initialEvents);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EventRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return events.filter((ev) => {
      if (q) {
        const hay = `${ev.title} ${ev.venue_name ?? ""} ${ev.event_type}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (statusFilter !== "all" && ev.status !== statusFilter) return false;
      if (categoryFilter !== "all" && ev.category_id !== categoryFilter) return false;
      return true;
    });
  }, [events, search, statusFilter, categoryFilter]);

  async function handleTogglePublish(ev: EventRecord) {
    setBusyId(ev.id);
    setError(null);
    const isCurrentlyPublished =
      ev.status === "published" || ev.status === "registration_open";
    const nextStatus = isCurrentlyPublished ? "draft" : "published";

    const supabase = createClient();
    const { error: updateError } = await supabase
      .from("events")
      .update({
        status: nextStatus,
        published_at: nextStatus === "published" ? ev.published_at || new Date().toISOString() : ev.published_at,
      })
      .eq("id", ev.id);

    if (updateError) {
      setError(updateError.message);
      setBusyId(null);
      return;
    }

    setEvents((prev) =>
      prev.map((item) => (item.id === ev.id ? { ...item, status: nextStatus } : item))
    );
    setBusyId(null);
    router.refresh();
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);

    const supabase = createClient();
    const { error: deleteError } = await supabase
      .from("events")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", deleteTarget.id);

    if (deleteError) {
      setError(deleteError.message);
      setDeleting(false);
      return;
    }

    setEvents((prev) => prev.filter((item) => item.id !== deleteTarget.id));
    setDeleting(false);
    setDeleteTarget(null);
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Events</h1>
          <p className="mt-1 text-sm text-slate-500">
            Create, edit, publish, and manage all your campus events.
          </p>
        </div>
        <Link
          href="/organizer/events/new"
          className="inline-flex items-center justify-center gap-2 rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800"
        >
          <PlusCircle className="h-4 w-4" />
          Create Event
        </Link>
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search events..."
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
          <option value="draft">Draft</option>
          <option value="published">Published</option>
          <option value="registration_open">Registration Open</option>
          <option value="registration_closed">Registration Closed</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter by category"
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700"
        >
          <option value="all">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <p className="text-sm font-medium text-slate-900">
            {events.length === 0 ? "No events created yet" : "No events match your filters"}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {events.length === 0
              ? "Click Create Event to set up your first campus event."
              : "Try adjusting your search or status filter."}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase tracking-wider text-slate-500">
                <th className="px-4 py-3">Event</th>
                <th className="px-4 py-3">Schedule &amp; Venue</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Registrations</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((ev) => {
                const isPublished =
                  ev.status === "published" || ev.status === "registration_open";
                return (
                  <tr key={ev.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-slate-900">{ev.title}</p>
                      <p className="text-xs text-slate-500">
                        {ev.category?.name || ev.event_type} · {ev.participation_mode}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      <p>{formatDateTime(ev.start_at)}</p>
                      <p className="text-slate-400">
                        {ev.delivery_mode === "online" ? "Online" : ev.venue_name || "Venue TBA"}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <EventStatusBadge status={ev.status} />
                    </td>
                    <td className="px-4 py-3.5">
                      <Link
                        href={`/organizer/events/${ev.id}/registrations`}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 hover:underline"
                      >
                        <Users className="h-3.5 w-3.5" />
                        {ev.registration_count}
                        {ev.max_capacity ? ` / ${ev.max_capacity}` : ""}
                      </Link>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={busyId === ev.id}
                          onClick={() => handleTogglePublish(ev)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                          title={isPublished ? "Unpublish to draft" : "Publish event"}
                        >
                          <Globe className="h-3.5 w-3.5" />
                          {busyId === ev.id
                            ? "..."
                            : isPublished
                            ? "Unpublish"
                            : "Publish"}
                        </button>

                        {isPublished && (
                          <Link
                            href={`/events/${ev.slug}`}
                            className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
                            title="View public page"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Link>
                        )}

                        <Link
                          href={`/organizer/events/${ev.id}/edit`}
                          className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
                          title="Edit event"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </Link>

                        <button
                          type="button"
                          onClick={() => setDeleteTarget(ev)}
                          className="rounded-md border border-red-200 bg-white p-1.5 text-red-600 hover:bg-red-50"
                          title="Delete event"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete event?"
        description={`Are you sure you want to delete "${deleteTarget?.title}"? This will remove it from the participant portal.`}
        confirmLabel="Delete Event"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}