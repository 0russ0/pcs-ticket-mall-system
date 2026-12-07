"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Flags = { collectorEnabled: boolean; pointsEnabled: boolean; pointsPreview: boolean };

export default function CrSettingsClient({
  initialFlags,
  googleReady,
  studentOus,
}: {
  initialFlags: Flags;
  googleReady: boolean;
  studentOus: string[];
}) {
  const router = useRouter();
  const [flags, setFlags] = useState(initialFlags);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function save(patch: Partial<Flags>) {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/charged-ready/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (res.ok) setFlags((f) => ({ ...f, ...patch }));
      else setMessage("Could not save that change.");
    } finally {
      setBusy(false);
    }
  }

  async function runNow() {
    setBusy(true);
    setMessage("Pulling data from Google…");
    try {
      const res = await fetch("/api/charged-ready/collect", { method: "POST" });
      const r = await res.json();
      setMessage(
        r.status === "ok" || r.status === "partial"
          ? `Done: ${r.devicesReporting} of ${r.devicesSeen} devices reported, ${r.samplesNew} new readings, ${r.pairingsChanged} pairings updated.${r.errors?.length ? " Some parts had errors — see the last run." : ""}`
          : `Not run: ${r.reason ?? r.errors?.join("; ") ?? "unknown error"}`
      );
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card space-y-4">
      <h2 className="font-bold">Switches</h2>
      {!googleReady && (
        <p className="text-sm text-amber-700">The Google connection isn&apos;t fully set up yet, so no data can be pulled.</p>
      )}
      {studentOus.length > 0 && (
        <p className="text-xs text-gray-500">Student Chromebooks are read from: {studentOus.join(", ")}</p>
      )}

      <Toggle
        label="Collect battery data"
        help="Pulls battery readings from Google every hour on school days. Read-only — nothing is changed in Google."
        checked={flags.collectorEnabled}
        disabled={busy}
        onChange={(v) => save({ collectorEnabled: v })}
      />
      <Toggle
        label="Charged & Ready points"
        help="Master switch. When off, no Charged & Ready points are awarded to anyone; data and the dashboard keep working."
        checked={flags.pointsEnabled}
        disabled={busy}
        onChange={(v) => save({ pointsEnabled: v })}
      />
      <Toggle
        label="Preview mode for points"
        help="When on, the daily awards are calculated and shown for review but not posted to students."
        checked={flags.pointsPreview}
        disabled={busy}
        onChange={(v) => save({ pointsPreview: v })}
      />

      <div className="flex items-center gap-3">
        <button className="btn btn-secondary" disabled={busy || !googleReady} onClick={runNow}>
          Pull data now
        </button>
        {message && <p className="text-sm text-gray-600">{message}</p>}
      </div>
    </div>
  );
}

function Toggle({
  label,
  help,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  help: string;
  checked: boolean;
  disabled: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-start gap-3 cursor-pointer">
      <input type="checkbox" className="mt-1 h-4 w-4" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-xs text-gray-500">{help}</span>
      </span>
    </label>
  );
}
