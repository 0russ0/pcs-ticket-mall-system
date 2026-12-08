import { auth } from "@/auth";
import { notFound } from "next/navigation";
import { getOverview } from "@/lib/charged-ready/queries";
import { getEnabledConfig } from "@/lib/charged-ready/config";

export const dynamic = "force-dynamic";

const ET: Intl.DateTimeFormatOptions = { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" };
const fmt = (d: Date | null | undefined) => (d ? d.toLocaleString("en-US", ET) : "—");

const CONDITION_LABEL = {
  replace_now: { text: "Replace now", cls: "bg-red-100 text-red-700" },
  replace_soon: { text: "Replace soon", cls: "bg-amber-100 text-amber-800" },
  worn: { text: "Worn", cls: "bg-yellow-50 text-yellow-800" },
  ok: { text: "OK", cls: "bg-green-100 text-green-700" },
  unknown: { text: "Unknown", cls: "bg-gray-100 text-gray-600" },
} as const;

export default async function ChargedReadyOverview() {
  const session = await auth();
  // C&R admins (teachers/power users added by email) see the pertinent info only;
  // battery cycle counts and the replace-now/soon status are for admins.
  const isAdmin = session?.user?.role === "admin";
  const cfg = await getEnabledConfig(session?.user?.schoolId);
  if (!cfg) notFound();
  const { devices, reporting24h, paired, runs, replacement, unpaired } = await getOverview(cfg.schoolId, cfg.studentOuPaths);
  const lastRun = runs[0];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Student Chromebooks" value={devices} />
        <Stat label="Reported in last 24h" value={reporting24h} />
        <Stat label="Paired to a student" value={paired} />
        <Stat label="Batteries to replace" value={replacement.filter((r) => r.condition !== "worn").length} />
      </div>

      <div className="card text-sm">
        <span className="font-medium">Last data pull: </span>
        {lastRun ? (
          <>
            {fmt(lastRun.startedAt)} · <span className={lastRun.status === "ok" ? "text-green-700" : "text-amber-700"}>{lastRun.status}</span>
            {" · "}
            {lastRun.devicesReporting} of {lastRun.devicesSeen} devices reported, {lastRun.samplesNew} new readings
          </>
        ) : (
          <span className="text-gray-500">none yet</span>
        )}
      </div>

      <section className="card space-y-3">
        <div>
          <h2 className="font-bold">Batteries needing replacement</h2>
          <p className="text-xs text-gray-500">
            Health = how much charge the battery holds now compared with new.
            {isAdmin && (
              <> Google&apos;s own flag is used when present; otherwise under 50% = replace now, under 60% = replace soon, under 70% = worn.</>
            )}
          </p>
        </div>
        {replacement.length === 0 ? (
          <p className="text-sm text-gray-400 italic">No worn batteries found yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-gray-500 border-b">
                <tr>
                  <th className="py-2 pr-3">Serial</th>
                  <th className="py-2 pr-3">Model</th>
                  <th className="py-2 pr-3">Student</th>
                  <th className="py-2 pr-3">Grade</th>
                  <th className="py-2 pr-3 text-right">Health</th>
                  {isAdmin && <th className="py-2 pr-3 text-right">Cycles</th>}
                  {isAdmin && <th className="py-2">Status</th>}
                </tr>
              </thead>
              <tbody className="divide-y">
                {replacement.map((r) => (
                  <tr key={r.deviceId}>
                    <td className="py-2 pr-3 font-mono text-xs">{r.serialNumber}{r.assetId ? <span className="text-gray-400"> · {r.assetId}</span> : null}</td>
                    <td className="py-2 pr-3">{r.model ?? "—"}</td>
                    <td className="py-2 pr-3">{r.student?.name ?? <span className="text-gray-400">Unpaired</span>}</td>
                    <td className="py-2 pr-3">{r.student?.grade ?? "—"}</td>
                    <td className="py-2 pr-3 text-right">{r.healthPct !== null ? `${Math.round(r.healthPct)}%` : "—"}</td>
                    {isAdmin && <td className="py-2 pr-3 text-right">{r.cycleCount ?? "—"}</td>}
                    {isAdmin && (
                      <td className="py-2">
                        <span className={`badge ${CONDITION_LABEL[r.condition].cls}`}>{CONDITION_LABEL[r.condition].text}</span>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card space-y-3">
        <div>
          <h2 className="font-bold">Chromebooks not paired to a student ({unpaired.length}{unpaired.length === 100 ? "+" : ""})</h2>
          <p className="text-xs text-gray-500">No current Bulldog Bank student has signed in to these recently.</p>
        </div>
        {unpaired.length === 0 ? (
          <p className="text-sm text-gray-400 italic">Every tracked Chromebook is paired.</p>
        ) : (
          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-sm">
              <thead className="text-left text-gray-500 border-b">
                <tr>
                  <th className="py-2 pr-3">Serial</th>
                  <th className="py-2 pr-3">Model</th>
                  <th className="py-2 pr-3">OU</th>
                  <th className="py-2">Last check-in</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {unpaired.map((d) => (
                  <tr key={d.id}>
                    <td className="py-2 pr-3 font-mono text-xs">{d.serialNumber}</td>
                    <td className="py-2 pr-3">{d.model ?? "—"}</td>
                    <td className="py-2 pr-3 text-xs text-gray-500">{d.orgUnitPath ?? "—"}</td>
                    <td className="py-2">{fmt(d.lastSyncAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="card">
      <p className="text-xs text-gray-500">{label}</p>
      <p className="text-2xl font-bold">{value}</p>
    </div>
  );
}
