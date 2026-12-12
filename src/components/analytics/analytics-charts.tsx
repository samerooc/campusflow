"use client";

import React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card } from "@/components/ui/primitives";

export function AnalyticsCharts({
  dailyRegistrations,
  eventBreakdown,
}: {
  dailyRegistrations: Array<{ date: string; count: number }>;
  eventBreakdown: Array<{ name: string; registrations: number; attendance: number }>;
}) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card className="p-5 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">Daily Registration Trend</h3>
        {dailyRegistrations.length === 0 ? (
          <div className="flex h-56 items-center justify-center text-xs text-slate-500">
            No registration records yet.
          </div>
        ) : (
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailyRegistrations}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#1d4ed8" name="Registrations" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      <Card className="p-5 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">
          Registrations vs Attendance by Event
        </h3>
        {eventBreakdown.length === 0 ? (
          <div className="flex h-56 items-center justify-center text-xs text-slate-500">
            No event data available yet.
          </div>
        ) : (
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={eventBreakdown}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="registrations" fill="#334155" name="Registrations" />
                <Bar dataKey="attendance" fill="#059669" name="Checked In" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>
    </div>
  );
}