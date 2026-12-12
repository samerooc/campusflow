"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Building2,
  Calendar,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  FileText,
  FolderTree,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  QrCode,
  Settings,
  ShieldAlert,
  Users,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";

export interface NavItem {
  label: string;
  href: string;
  icon: string;
}

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  dashboard: LayoutDashboard,
  calendar: Calendar,
  registrations: ClipboardList,
  checkin: QrCode,
  announcements: Megaphone,
  analytics: BarChart3,
  institutions: Building2,
  departments: FolderTree,
  users: Users,
  audit: ShieldAlert,
  settings: Settings,
  events: CheckSquare,
  reports: FileText,
};

export function PortalShell({
  portalTitle,
  navItems,
  userEmail,
  userName,
  unreadNotifications = 0,
  children,
}: {
  portalTitle: string;
  navItems: NavItem[];
  userEmail: string;
  userName?: string | null;
  unreadNotifications?: number;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const segments = pathname.split("/").filter(Boolean);

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "no-print hidden border-r border-slate-200 bg-white md:flex md:flex-col transition-all duration-150",
          collapsed ? "w-16" : "w-60"
        )}
      >
        <div className="flex h-14 items-center justify-between border-b border-slate-200 px-3">
          {!collapsed ? (
            <Link href="/" className="flex items-center gap-2 font-semibold text-slate-900">
              <span className="flex h-7 w-7 items-center justify-center rounded bg-[var(--brand-accent)] text-xs font-bold text-white">
                CF
              </span>
              <span className="text-sm truncate">{portalTitle}</span>
            </Link>
          ) : (
            <Link
              href="/"
              className="mx-auto flex h-7 w-7 items-center justify-center rounded bg-[var(--brand-accent)] text-xs font-bold text-white"
            >
              CF
            </Link>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="rounded p-1 text-slate-500 hover:bg-slate-100"
            aria-label="Toggle sidebar"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-2">
          {navItems.map((item) => {
            const Icon = ICON_MAP[item.icon] ?? LayoutDashboard;
            const active =
              pathname === item.href ||
              (item.href !== "/organizer" &&
                item.href !== "/admin" &&
                pathname.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-slate-100 text-slate-900"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                )}
                title={collapsed ? item.label : undefined}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed ? <span className="truncate">{item.label}</span> : null}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-2 space-y-1">
          <Link
            href="/events"
            className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            <Calendar className="h-4 w-4 shrink-0" />
            {!collapsed ? <span>Public Portal</span> : null}
          </Link>
          <form action="/auth/signout" method="post">
            <button
              type="submit"
              className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              {!collapsed ? <span>Sign out</span> : null}
            </button>
          </form>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 flex w-64 flex-col bg-white border-r border-slate-200">
            <div className="flex h-14 items-center justify-between border-b border-slate-200 px-4">
              <span className="text-sm font-semibold">{portalTitle}</span>
              <button type="button" onClick={() => setMobileOpen(false)}>
                <X className="h-5 w-5 text-slate-600" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 p-2">
              {navItems.map((item) => {
                const Icon = ICON_MAP[item.icon] ?? LayoutDashboard;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>
      ) : null}

      {/* Main Content */}
      <div className="flex flex-1 flex-col min-w-0">
        <header className="no-print sticky top-0 z-20 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 md:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <nav aria-label="Breadcrumb" className="hidden sm:flex items-center gap-1.5 text-xs text-slate-500">
              {segments.map((seg, i) => (
                <React.Fragment key={i}>
                  {i > 0 ? <span>/</span> : null}
                  <span className={i === segments.length - 1 ? "font-medium text-slate-900 capitalize" : "capitalize"}>
                    {seg.replace(/-/g, " ")}
                  </span>
                </React.Fragment>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/notifications"
              className="text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              Notifications{unreadNotifications > 0 ? ` (${unreadNotifications})` : ""}
            </Link>
            <Link
              href="/profile"
              className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700"
            >
              {userName || userEmail}
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}