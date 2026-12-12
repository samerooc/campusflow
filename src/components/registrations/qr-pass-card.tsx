"use client";

import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Badge, Card } from "@/components/ui/primitives";

export function QrPassCard({
  signedToken,
  registrationCode,
  eventTitle,
  participantName,
  status,
  startAt,
  venueName,
}: {
  signedToken: string | null;
  registrationCode: string;
  eventTitle: string;
  participantName: string;
  status: string;
  startAt: string;
  venueName: string | null;
}) {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!signedToken || status !== "approved") return;
    QRCode.toDataURL(signedToken, {
      width: 240,
      margin: 2,
      color: { dark: "#0f172a", light: "#ffffff" },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(null));
  }, [signedToken, status]);

  return (
    <Card className="max-w-md p-6 space-y-4">
      <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-3">
        <div>
          <div className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Event Entry Pass
          </div>
          <h2 className="mt-0.5 text-base font-semibold text-slate-900">{eventTitle}</h2>
        </div>
        <Badge tone={status === "approved" ? "success" : status === "waitlisted" ? "warning" : "neutral"}>
          {status}
        </Badge>
      </div>

      <div className="flex flex-col items-center justify-center rounded-md border border-slate-200 bg-slate-50 p-6">
        {status === "approved" && qrDataUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={qrDataUrl}
            alt={`QR Pass for ${registrationCode}`}
            className="h-52 w-52 rounded border border-slate-200 bg-white p-2"
          />
        ) : status === "approved" ? (
          <p className="text-xs text-slate-500">Generating QR code...</p>
        ) : (
          <p className="text-center text-xs text-slate-600">
            QR pass is available once your registration status is <strong>approved</strong>.
          </p>
        )}
        <div className="mt-3 font-mono text-sm font-semibold tracking-wider text-slate-900">
          {registrationCode}
        </div>
      </div>

      <div className="space-y-1.5 text-xs text-slate-600">
        <div className="flex justify-between">
          <span className="text-slate-500">Participant</span>
          <span className="font-medium text-slate-900">{participantName}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-500">Starts</span>
          <span className="font-medium text-slate-900">{new Date(startAt).toLocaleString()}</span>
        </div>
        {venueName ? (
          <div className="flex justify-between">
            <span className="text-slate-500">Venue</span>
            <span className="font-medium text-slate-900">{venueName}</span>
          </div>
        ) : null}
      </div>
    </Card>
  );
}