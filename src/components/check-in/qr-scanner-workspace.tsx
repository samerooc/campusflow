"use client";

import React, { useEffect, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { manualCheckInAction } from "@/lib/actions/check-in";
import { Alert, Button, Card, Input, Label, Select } from "@/components/ui/primitives";

interface EventOption {
  id: string;
  title: string;
  sessions: Array<{ id: string; title: string }>;
}

interface OfflineItem {
  token: string;
  eventId: string;
  sessionId: string | null;
  queuedAt: string;
}

export function QrScannerWorkspace({ events }: { events: EventOption[] }) {
  const [eventId, setEventId] = useState(events[0]?.id ?? "");
  const [sessionId, setSessionId] = useState("");
  const [manualCode, setManualCode] = useState("");
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState<{ tone: "success" | "danger" | "warning"; text: string } | null>(
    null
  );
  const [offlineQueue, setOfflineQueue] = useState<OfflineItem[]>([]);
  const scannerRef = useRef<Html5Qrcode | null>(null);

  const selectedEvent = events.find((e) => e.id === eventId);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("campusflow_offline_checkins");
      if (saved) setOfflineQueue(JSON.parse(saved) as OfflineItem[]);
    } catch {
      // Ignore storage errors
    }
  }, []);

  function saveQueue(next: OfflineItem[]) {
    setOfflineQueue(next);
    try {
      localStorage.setItem("campusflow_offline_checkins", JSON.stringify(next));
    } catch {
      // Ignore
    }
  }

  async function verifyToken(token: string) {
    if (!eventId) return;
    if (!navigator.onLine) {
      const next = [
        ...offlineQueue,
        { token, eventId, sessionId: sessionId || null, queuedAt: new Date().toISOString() },
      ];
      saveQueue(next);
      setResult({
        tone: "warning",
        text: "Offline detected: scan queued locally and will sync when online.",
      });
      return;
    }

    try {
      const res = await fetch("/api/qr/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          eventId,
          sessionId: sessionId || null,
          method: "qr",
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        data?: { participant_name: string; registration_code: string };
      };
      if (!res.ok) {
        setResult({ tone: "danger", text: json.error ?? "Check-in failed." });
        return;
      }
      setResult({
        tone: "success",
        text: `Checked in: ${json.data?.participant_name} (${json.data?.registration_code})`,
      });
    } catch {
      setResult({ tone: "danger", text: "Network error during verification." });
    }
  }

  async function startCamera() {
    if (scanning) return;
    setResult(null);
    try {
      const scanner = new Html5Qrcode("qr-reader-region");
      scannerRef.current = scanner;
      setScanning(true);
      await scanner.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        async (decodedText) => {
          await scanner.pause(true);
          await verifyToken(decodedText);
          setTimeout(() => {
            try {
              scanner.resume();
            } catch {
              // Ignore if stopped
            }
          }, 1500);
        },
        () => {}
      );
    } catch (err) {
      setScanning(false);
      setResult({
        tone: "danger",
        text: err instanceof Error ? err.message : "Unable to access camera.",
      });
    }
  }

  async function stopCamera() {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
        scannerRef.current.clear();
      } catch {
        // Ignore
      }
      scannerRef.current = null;
    }
    setScanning(false);
  }

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!eventId || !manualCode.trim()) return;
    setResult(null);
    const res = await manualCheckInAction(eventId, manualCode, sessionId || null);
    if (!res.success || !res.data) {
      setResult({ tone: "danger", text: res.error ?? "Manual check-in failed." });
      return;
    }
    setResult({
      tone: "success",
      text: `Checked in: ${res.data.participant_name} (${res.data.registration_code})`,
    });
    setManualCode("");
  }

  async function syncOfflineQueue() {
    if (offlineQueue.length === 0) return;
    const remaining: OfflineItem[] = [];
    let synced = 0;
    for (const item of offlineQueue) {
      try {
        const res = await fetch("/api/qr/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            token: item.token,
            eventId: item.eventId,
            sessionId: item.sessionId,
            method: "offline_sync",
          }),
        });
        if (res.ok || res.status === 409) {
          synced++;
        } else {
          remaining.push(item);
        }
      } catch {
        remaining.push(item);
      }
    }
    saveQueue(remaining);
    setResult({ tone: "success", text: `Synced ${synced} offline check-in(s).` });
  }

  return (
    <div className="space-y-6">
      <Card className="p-5 grid gap-4 sm:grid-cols-2">
        <div>
          <Label>Target Event</Label>
          <Select
            value={eventId}
            onChange={(e) => {
              setEventId(e.target.value);
              setSessionId("");
            }}
          >
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label>Session (optional)</Label>
          <Select value={sessionId} onChange={(e) => setSessionId(e.target.value)}>
            <option value="">Main Event Check-in</option>
            {(selectedEvent?.sessions ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </Select>
        </div>
      </Card>

      {result ? <Alert tone={result.tone}>{result.text}</Alert> : null}

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">QR Camera Scanner</h2>
            {!scanning ? (
              <Button size="sm" onClick={startCamera} disabled={!eventId}>
                Start Camera
              </Button>
            ) : (
              <Button size="sm" variant="outline" onClick={stopCamera}>
                Stop Camera
              </Button>
            )}
          </div>
          <div
            id="qr-reader-region"
            className="min-h-[240px] rounded-md border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center text-xs text-slate-500"
          >
            {!scanning ? "Camera inactive. Click Start Camera to scan passes." : null}
          </div>
        </Card>

        <Card className="p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Manual Registration Code Check-in</h2>
          <form onSubmit={handleManualSubmit} className="space-y-3">
            <div>
              <Label htmlFor="manualCode">Registration Code</Label>
              <Input
                id="manualCode"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="e.g. CF-1A2B3C4D"
                required
              />
            </div>
            <Button type="submit" variant="secondary" disabled={!eventId}>
              Verify &amp; Check In
            </Button>
          </form>

          {offlineQueue.length > 0 ? (
            <div className="border-t border-slate-200 pt-4 space-y-2">
              <div className="text-xs font-medium text-amber-800">
                {offlineQueue.length} offline check-in(s) pending sync
              </div>
              <Button size="sm" variant="outline" onClick={syncOfflineQueue}>
                Sync Offline Queue
              </Button>
            </div>
          ) : null}
        </Card>
      </div>
    </div>
  );
}