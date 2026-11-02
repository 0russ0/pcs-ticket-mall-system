"use client";

import { useEffect, useState } from "react";
import { houseBadgeUrl } from "@/lib/houseLogos";

type Hit = {
  id: number;
  firstName: string;
  lastName: string;
  grade: string;
  homeroom: string;
  totalPoints: number;
};

type Entry = {
  kind: "order" | "award" | "campaign" | "bulldog";
  id: number;
  at: string;
  points: number;
  affectsBalance: boolean;
  title: string;
  detail: string | null;
  by: string | null;
  status?: string;
  note?: string | null;
};

type Ledger = {
  student: {
    id: number;
    externalId: string | null;
    firstName: string;
    lastName: string;
    grade: string;
    homeroom: string;
    team: string;
    totalPoints: number;
    lifetimePoints: number;
    googleEmail: string | null;
  };
  entries: Entry[];
  summary: {
    orderCount: number;
    cancelledCount: number;
    awaitingPickup: number;
    awaitingApproval: number;
    spentAllTime: number;
    credits: number;
    debits: number;
    accounted: number;
    unexplained: number;
    storedBalance: number;
    lifetimePoints: number;
  };
};

const STATUS_STYLE: Record<string, string> = {
  pending: "bg-amber-100 text-amber-800",
  approved: "bg-blue-100 text-blue-800",
  completed: "bg-green-100 text-green-800",
  cancelled: "bg-red-100 text-red-800",
};

const KIND_ICON: Record<Entry["kind"], string> = {
  order: "🛍️",
  award: "⭐",
  campaign: "🏁",
  bulldog: "🏅",
};

type Filter = "all" | "orders" | "points";

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export default function StudentHistoryClient() {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [searching, setSearching] = useState(false);
  const [ledger, setLedger] = useState<Ledger | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");

  // Debounced search so typing a name doesn't fire a request per keystroke.
  useEffect(() => {
    if (query.trim().length < 2) {
      setHits([]);
      return;
    }
    const t = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/students/search?q=${encodeURIComponent(query)}`);
        setHits(res.ok ? await res.json() : []);
      } catch {
        setHits([]);
      } finally {
        setSearching(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [query]);

  async function pick(hit: Hit) {
    setQuery("");
    setHits([]);
    setError(null);
    setLoading(true);
    setFilter("all");
    try {
      const res = await fetch(`/api/admin/students/${hit.id}/ledger`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not load that student's history.");
        setLedger(null);
        return;
      }
      setLedger(data);
    } catch {
      setError("Could not reach the server.");
      setLedger(null);
    } finally {
      setLoading(false);
    }
  }

  const s = ledger?.summary;
  const entries = ledger?.entries ?? [];

  // Running balance, computed oldest-first from whatever the ledger cannot
  // account for, so the newest row lands exactly on the stored balance.
  const balanceAfter = new Map<string, number>();
  if (s) {
    let run = s.unexplained;
    for (let i = entries.length - 1; i >= 0; i--) {
      const e = entries[i];
      if (e.affectsBalance) run += e.points;
      balanceAfter.set(`${e.kind}-${e.id}`, run);
    }
  }

  const visible = entries.filter((e) =>
    filter === "all" ? true : filter === "orders" ? e.kind === "order" : e.kind !== "order"
  );

  return (
    <div className="space-y-4">
      {/* Search */}
      <div className="card">
        <label htmlFor="student-search" className="block text-sm font-medium mb-1.5">
          Find a student
        </label>
        <input
          id="student-search"
          className="input"
          placeholder="Start typing a name..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoComplete="off"
        />
        {query.trim().length >= 2 && (
          <div className="mt-2 border rounded-lg divide-y overflow-hidden">
            {searching && hits.length === 0 && (
              <p className="px-3 py-2 text-sm text-gray-400">Searching…</p>
            )}
            {!searching && hits.length === 0 && (
              <p className="px-3 py-2 text-sm text-gray-400">No students match that.</p>
            )}
            {hits.map((h) => (
              <button
                key={h.id}
                onClick={() => pick(h)}
                className="w-full flex items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-blue-50"
              >
                <span className="font-medium">
                  {h.lastName}, {h.firstName}
                </span>
                <span className="text-xs text-gray-400 shrink-0">
                  Gr {h.grade} · {h.homeroom} · {h.totalPoints} pts
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {loading && <p className="text-sm text-gray-500">Loading history…</p>}
      {error && (
        <div className="card bg-red-50 text-red-800 text-sm">{error}</div>
      )}

      {ledger && s && (
        <>
          {/* Student header */}
          <div className="card space-y-3">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <h2 className="text-xl font-bold">
                  {ledger.student.firstName} {ledger.student.lastName}
                </h2>
                <p className="text-sm text-gray-500 flex items-center gap-1.5 flex-wrap">
                  Grade {ledger.student.grade} · {ledger.student.homeroom}
                  {houseBadgeUrl(ledger.student.team) && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={houseBadgeUrl(ledger.student.team)!}
                      alt=""
                      className="w-4 h-4 rounded-full"
                    />
                  )}
                  {ledger.student.team}
                  {ledger.student.externalId && ` · ID ${ledger.student.externalId}`}
                </p>
              </div>
              <div className="text-right">
                <p className="text-2xl font-bold text-blue-600 tabular-nums">
                  {s.storedBalance}
                </p>
                <p className="text-xs text-gray-400">spendable now</p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
              <Stat label="Earned all time" value={s.lifetimePoints} />
              <Stat label="Spent all time" value={s.spentAllTime} />
              <Stat label="Orders placed" value={s.orderCount} />
              <Stat
                label="Waiting"
                value={s.awaitingApproval + s.awaitingPickup}
                hint={
                  s.awaitingApproval + s.awaitingPickup > 0
                    ? `${s.awaitingApproval} to approve · ${s.awaitingPickup} to pick up`
                    : undefined
                }
              />
            </div>

            {s.unexplained !== 0 && (
              <div className="rounded-md bg-amber-50 text-amber-900 text-sm px-3 py-2">
                <strong className="font-semibold">
                  {s.unexplained > 0 ? "+" : ""}
                  {s.unexplained} points aren&apos;t explained by the history below.
                </strong>{" "}
                Awards and orders account for {s.accounted}, but the balance is{" "}
                {s.storedBalance}. Direct balance edits on Manage Students, the
                point reset and the year reset all change the balance without
                leaving a record, so that gap is almost certainly one of those.
              </div>
            )}
          </div>

          {/* Filter */}
          <div className="flex gap-2">
            {(
              [
                ["all", `Everything (${entries.length})`],
                ["orders", `Orders (${entries.filter((e) => e.kind === "order").length})`],
                ["points", `Points (${entries.filter((e) => e.kind !== "order").length})`],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                onClick={() => setFilter(k)}
                className={`text-sm px-3 py-1.5 rounded-md font-medium ${
                  filter === k
                    ? "bg-blue-600 text-white"
                    : "bg-white border text-gray-600 hover:bg-gray-50"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Timeline */}
          {visible.length === 0 ? (
            <div className="card text-center text-gray-400 text-sm py-8">
              Nothing to show for this filter.
            </div>
          ) : (
            <div className="divide-y border rounded-lg overflow-hidden bg-white">
              {visible.map((e) => (
                <div key={`${e.kind}-${e.id}`} className="flex gap-3 px-3 py-2.5 text-sm">
                  <span className="shrink-0 text-base leading-5" aria-hidden="true">
                    {KIND_ICON[e.kind]}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="font-medium">{e.title}</span>
                      {e.status && (
                        <span
                          className={`badge text-xs ${STATUS_STYLE[e.status] ?? "bg-gray-100 text-gray-700"}`}
                        >
                          {e.status}
                        </span>
                      )}
                      <span className="text-xs text-gray-400">{fmtDate(e.at)}</span>
                    </div>
                    {e.detail && (
                      <p className="text-xs text-gray-500 mt-0.5 break-words">{e.detail}</p>
                    )}
                    {e.note && (
                      <p className="text-xs text-gray-400 mt-0.5 italic break-words">
                        Note: {e.note}
                      </p>
                    )}
                    {e.by && <p className="text-xs text-gray-400 mt-0.5">{e.by}</p>}
                  </div>
                  <div className="shrink-0 text-right">
                    <p
                      className={`font-bold tabular-nums ${
                        !e.affectsBalance
                          ? "text-gray-300"
                          : e.points > 0
                            ? "text-green-600"
                            : "text-red-600"
                      }`}
                    >
                      {!e.affectsBalance
                        ? "—"
                        : `${e.points > 0 ? "+" : ""}${e.points}`}
                    </p>
                    <p className="text-xs text-gray-400 tabular-nums">
                      {balanceAfter.get(`${e.kind}-${e.id}`)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
          <p className="text-xs text-gray-400 text-center">
            The small grey number is the running balance after that entry.
          </p>
        </>
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: number;
  hint?: string;
}) {
  return (
    <div className="rounded-md bg-gray-50 px-2 py-2">
      <p className="text-lg font-bold tabular-nums">{value}</p>
      <p className="text-xs text-gray-500 leading-tight">{label}</p>
      {hint && <p className="text-xs text-gray-400 mt-0.5 leading-tight">{hint}</p>}
    </div>
  );
}
