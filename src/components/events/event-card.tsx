import Link from "next/link";
import { Calendar, MapPin, Users, Video } from "lucide-react";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import { Badge, Card } from "@/components/ui/primitives";

export interface EventCardData {
  id: string;
  slug: string;
  title: string;
  short_summary: string | null;
  event_type: string;
  delivery_mode: "online" | "offline" | "hybrid";
  venue_name: string | null;
  start_at: string;
  end_at: string;
  max_capacity: number | null;
  is_paid: boolean;
  fee_amount: number;
  fee_currency: string;
  status: string;
  organizer_name: string;
  category_name?: string | null;
  department_name?: string | null;
}

export function EventCard({ event }: { event: EventCardData }) {
  const statusTone =
    event.status === "registration_open" || event.status === "published"
      ? "success"
      : event.status === "ongoing"
      ? "info"
      : event.status === "cancelled"
      ? "danger"
      : "neutral";

  return (
    <Card className="flex flex-col justify-between p-5 transition-colors hover:border-slate-300">
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            {event.category_name || event.event_type}
          </span>
          <Badge tone={statusTone}>{event.status.replace(/_/g, " ")}</Badge>
        </div>
        <Link href={`/events/${event.slug}`} className="mt-2 block">
          <h3 className="text-base font-semibold text-slate-900 hover:text-[var(--brand-accent)] line-clamp-2">
            {event.title}
          </h3>
        </Link>
        {event.short_summary ? (
          <p className="mt-1.5 text-xs text-slate-600 line-clamp-2">{event.short_summary}</p>
        ) : null}

        <div className="mt-4 space-y-1.5 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span>{formatDateTime(event.start_at)}</span>
          </div>
          <div className="flex items-center gap-2">
            {event.delivery_mode === "online" ? (
              <Video className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            ) : (
              <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            )}
            <span className="truncate">
              {event.delivery_mode === "online"
                ? "Online Event"
                : event.venue_name || event.delivery_mode}
            </span>
          </div>
          {event.max_capacity ? (
            <div className="flex items-center gap-2">
              <Users className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span>Capacity: {event.max_capacity}</span>
            </div>
          ) : null}
        </div>
      </div>

      <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3">
        <span className="text-xs font-medium text-slate-700">
          {event.is_paid ? formatCurrency(event.fee_amount, event.fee_currency) : "Free"}
        </span>
        <Link
          href={`/events/${event.slug}`}
          className="text-xs font-semibold text-[var(--brand-accent)] hover:underline"
        >
          View details &rarr;
        </Link>
      </div>
    </Card>
  );
}