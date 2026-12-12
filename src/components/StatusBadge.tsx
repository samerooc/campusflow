import { cn, EVENT_STATUS_LABELS, REGISTRATION_STATUS_LABELS } from "@/lib/utils";

export function EventStatusBadge({ status }: { status: string }) {
  const cfg = EVENT_STATUS_LABELS[status] ?? {
    label: status,
    className: "bg-slate-100 text-slate-700 border-slate-200",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium",
        cfg.className
      )}
    >
      {cfg.label}
    </span>
  );
}

export function RegistrationStatusBadge({ status }: { status: string }) {
  const cfg = REGISTRATION_STATUS_LABELS[status] ?? {
    label: status,
    className: "bg-slate-100 text-slate-700 border-slate-200",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium",
        cfg.className
      )}
    >
      {cfg.label}
    </span>
  );
}