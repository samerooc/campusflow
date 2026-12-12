"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Calendar, MapPin, PlusCircle, Search, Users } from "lucide-react";
import type { EventCategory, EventRecord, UserContext } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";
import { EventStatusBadge } from "@/components/StatusBadge";

interface EventCatalogProps {
  events: EventRecord[];
  categories: EventCategory[];
  user: UserContext | null;
  supabaseConfigured: boolean;
}

export function EventCatalog({
  events,
  categories,
  user,
  supabaseConfigured,
}: EventCatalogProps) {
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedMode, setSelectedMode] = useState("all");
  const [selectedParticipation, setSelectedParticipation] = useState("all");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return events.filter((ev) => {
      if (q) {
        const hay = `${ev.title} ${ev.short_summary ?? ""} ${ev.description} ${ev.venue_name ?? ""} ${ev.organizer_name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (selectedCategory !== "all" && ev.category_id !== selectedCategory) return false;
      if (selectedMode !== "all" && ev.delivery_mode !== selectedMode) return false;
      if (selectedParticipation !== "all" && ev.participation_mode !== selectedParticipation) return false;
      return true;
    });
  }, [events, search, selectedCategory, selectedMode, selectedParticipation]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Campus Events
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Discover workshops, competitions, seminars, and cultural events across campus.
          </p>
        </div>

        {user?.isOrganizer ? (
          <Link
            href="/organizer/events/new"
            className="inline-flex items-center gap-2 rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800"
          >
            <PlusCircle className="h-4 w-4" />
            Create Event
          </Link>
        ) : !user ? (
          <Link
            href="/signup"
            className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Host an Event
          </Link>
        ) : null}
      </div>

      {!supabaseConfigured && (
        <div className="mt-6 rounded-md border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          Supabase environment variables are not configured yet. Add{" "}
          <code className="font-mono text-xs">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
          <code className="font-mono text-xs">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> in{" "}
          <code className="font-mono text-xs">.env.local</code> to load live events.
        </div>
      )}

      {/* Search & Filters */}
      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative sm:col-span-2 lg:col-span-1">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search events, venues..."
            className="w-full rounded-md border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700"
          />
        </div>

        <select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          aria-label="Filter by category"
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700"
        >
          <option value="all">All categories</option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.name}
            </option>
          ))}
        </select>

        <select
          value={selectedMode}
          onChange={(e) => setSelectedMode(e.target.value)}
          aria-label="Filter by delivery mode"
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700"
        >
          <option value="all">All formats</option>
          <option value="offline">In-person</option>
          <option value="online">Online</option>
          <option value="hybrid">Hybrid</option>
        </select>

        <select
          value={selectedParticipation}
          onChange={(e) => setSelectedParticipation(e.target.value)}
          aria-label="Filter by participation mode"
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700"
        >
          <option value="all">Individual &amp; Team</option>
          <option value="individual">Individual only</option>
          <option value="team">Team only</option>
          <option value="both">Individual or Team</option>
        </select>
      </div>

      {/* Results */}
      {filtered.length === 0 ? (
        <div className="mt-10 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-6 py-14 text-center">
          <Calendar className="mx-auto h-10 w-10 text-slate-400" />
          <h2 className="mt-3 text-base font-semibold text-slate-900">
            {events.length === 0 ? "No published events yet" : "No matching events found"}
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
            {events.length === 0
              ? "When organizers publish campus events, they will appear here for participants to discover and register."
              : "Try clearing your search query or adjusting the category and format filters."}
          </p>
          <div className="mt-5 flex justify-center gap-3">
            {events.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setSelectedCategory("all");
                  setSelectedMode("all");
                  setSelectedParticipation("all");
                }}
                className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Reset filters
              </button>
            ) : user?.isOrganizer ? (
              <Link
                href="/organizer/events/new"
                className="inline-flex items-center gap-2 rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800"
              >
                <PlusCircle className="h-4 w-4" />
                Create First Event
              </Link>
            ) : (
              <Link
                href="/signup"
                className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800"
              >
                Sign up as Organizer
              </Link>
            )}
          </div>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((event) => (
            <Link
              key={event.id}
              href={`/events/${event.slug}`}
              className="group flex flex-col justify-between rounded-lg border border-slate-200 bg-white transition-colors hover:border-slate-300"
            >
              <div>
                {event.cover_image_url ? (
                  <div className="h-44 w-full overflow-hidden rounded-t-lg border-b border-slate-200 bg-slate-100">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={event.cover_image_url}
                      alt={event.title}
                      className="h-full w-full object-cover"
                    />
                  </div>
                ) : (
                  <div className="flex h-28 w-full items-center justify-between rounded-t-lg border-b border-slate-200 bg-slate-50 px-5">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      {event.category?.name || event.event_type}
                    </span>
                    <EventStatusBadge status={event.status} />
                  </div>
                )}

                <div className="p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-emerald-700">
                      {event.category?.name || event.event_type}
                    </span>
                    {event.cover_image_url && <EventStatusBadge status={event.status} />}
                  </div>

                  <h2 className="mt-2 line-clamp-2 text-base font-semibold text-slate-900 group-hover:text-emerald-700">
                    {event.title}
                  </h2>

                  {event.short_summary || event.description ? (
                    <p className="mt-1.5 line-clamp-2 text-sm text-slate-600">
                      {event.short_summary || event.description}
                    </p>
                  ) : null}

                  <div className="mt-4 space-y-1.5 text-xs text-slate-500">
                    <div className="flex items-center gap-2">
                      <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span>{formatDateTime(event.start_at)}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">
                        {event.delivery_mode === "online"
                          ? "Online Event"
                          : event.venue_name || "Venue TBA"}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Users className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span>
                        {event.participation_mode === "team"
                          ? "Team event"
                          : event.participation_mode === "both"
                          ? "Individual or Team"
                          : "Individual event"}
                        {event.max_capacity ? ` · ${event.max_capacity} seats` : ""}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs">
                <span className="truncate text-slate-500">
                  {event.institution?.name || event.organizer_name || "Campus Event"}
                </span>
                <span className="font-medium text-emerald-700 group-hover:underline">
                  View details →
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}