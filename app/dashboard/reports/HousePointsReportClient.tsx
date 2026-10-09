"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { TEAMS, TEAM_COLORS } from "@/lib/leaderboard";
import MultiSelectFilter from "@/components/MultiSelectFilter";

function escapeCell(val: unknown): string {
  const s = val === null || val === undefined ? "" : String(val);
  return s.includes(",") || s.includes('"') || s.includes("\n")
    ? `"${s.replace(/"/g, '""')}"`
    : s;
}
function toCSV(headers: string[], rows: unknown[][]): string {
  return [headers, ...rows].map((r) => r.map(escapeCell).join(",")).join("\n");
}
function downloadCSV(filename: string, csv: string) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const PERIODS = [
  { value: "week", label: "This Week" },
  { value: "month", label: "This Month" },
  { value: "semester", label: "This Semester" },
  { value: "year", label: "This Year" },
  { value: "all", label: "All Time" },
];

function getSince(period: string): string | null {
  const now = new Date();
  if (period === "week") { const d = new Date(now); d.setDate(d.getDate() - 7); return d.toISOString(); }
  if (period === "month") return new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  if (period === "semester") { const d = new Date(now); d.setMonth(d.getMonth() - 6); return d.toISOString(); }
  if (period === "year") return new Date(now.getFullYear(), 0, 1).toISOString();
  return null;
}

type Row = {
  id: number;
  date: string;
  house: string;
  points: number;
  reason: string | null;
  staffName: string;
  staffRole: string;
};

function Th({ label, col, sort, onSort }: { label: string; col: string; sort: [string, "asc" | "desc"]; onSort: (c: string) => void }) {
  const active = sort[0] === col;
  return (
    <th
      onClick={() => onSort(col)}
      className="px-3 py-2 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider cursor-pointer select-none whitespace-nowrap hover:text-gray-800"
    >
      {label}{active ? (sort[1] === "asc" ? " ↑" : " ↓") : ""}
    </th>
  );
}

export default function HousePointsReportClient() {
  const [period, setPeriod] = useState("month");
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<Row[]>([]);
  const [sort, setSort] = useState<[string, "asc" | "desc"]>(["date", "desc"]);
  const [houseFilter, setHouseFilter] = useState<string[]>([]);
  const [search, setSearch] = useState("");

  const since = useMemo(() => getSince(period), [period]);
  const sinceParam = since ? `?since=${encodeURIComponent(since)}` : "";
  const periodLabel = PERIODS.find((p) => p.value === period)?.label ?? period;

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await fetch(`/api/admin/reports/house-points${sinceParam}`).then((r) => r.json());
      setData(rows);
    } finally {
      setLoading(false);
    }
  }, [sinceParam]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const filtered = useMemo(() => {
    let rows = data;
    if (houseFilter.length > 0) rows = rows.filter((r) => houseFilter.includes(r.house));
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      rows = rows.filter((r) => r.reason?.toLowerCase().includes(q) || r.staffName.toLowerCase().includes(q));
    }
    return rows;
  }, [data, houseFilter, search]);

  function toggleSort(col: string) {
    setSort((prev) => (prev[0] === col && prev[1] === "asc" ? [col, "desc"] : [col, "asc"]));
  }

  const sortedRows = useMemo(() => {
    const [col, dir] = sort;
    return [...filtered].sort((a, b) => {
      const av = (a as unknown as Record<string, unknown>)[col] ?? "";
      const bv = (b as unknown as Record<string, unknown>)[col] ?? "";
      const cmp = typeof av === "number" && typeof bv === "number" ? av - bv : String(av).localeCompare(String(bv));
      return dir === "asc" ? cmp : -cmp;
    });
  }, [filtered, sort]);

  const houseTotals = useMemo(() => {
    const totals = new Map<string, number>();
    for (const r of filtered) totals.set(r.house, (totals.get(r.house) ?? 0) + r.points);
    return TEAMS.map((t) => ({ team: t, total: totals.get(t) ?? 0 })).sort((a, b) => b.total - a.total);
  }, [filtered]);

  function exportCSV() {
    const headers = ["ID", "Date", "House", "Points", "Reason", "Awarded By", "Role"];
    const rows = filtered.map((r) => [r.id, new Date(r.date).toLocaleString("en-US", { timeZone: "America/New_York" }), r.house, r.points, r.reason ?? "", r.staffName, r.staffRole]);
    downloadCSV(`house-points-${period}.csv`, toCSV(headers, rows));
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex gap-1.5 flex-wrap">
          {PERIODS.map((p) => (
            <button
              key={p.value}
              onClick={() => setPeriod(p.value)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                period === p.value ? "bg-gray-800 text-white border-gray-800" : "bg-white text-gray-600 border-gray-300 hover:border-gray-500"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <MultiSelectFilter label="Houses" options={[...TEAMS]} selected={houseFilter} onChange={setHouseFilter} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search reason or staff…"
            className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 w-48 focus:outline-none focus:ring-2 focus:ring-blue-400"
          />
          <button
            onClick={exportCSV}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-green-600 text-white text-sm font-semibold hover:bg-green-700 disabled:opacity-50 transition-colors"
          >
            ⬇ Export CSV
          </button>
        </div>
      </div>

      {/* Per-house totals — the "who's winning" summary for a competition recap */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {houseTotals.map((h, i) => (
          <div key={h.team} className="card text-center py-3" style={{ borderTop: `4px solid ${TEAM_COLORS[h.team]}` }}>
            <p className="text-2xl font-bold" style={{ color: TEAM_COLORS[h.team] }}>{h.total.toLocaleString()}</p>
            <p className="text-xs text-gray-500 mt-0.5">{i === 0 && h.total > 0 ? "🏆 " : ""}{h.team} ({periodLabel})</p>
          </div>
        ))}
      </div>

      {loading && <p className="text-center text-gray-400 py-12">Loading…</p>}

      {!loading && (
        <div className="overflow-x-auto rounded-xl border">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 border-b">
              <tr>
                {[
                  ["date", "Date"], ["house", "House"], ["points", "Points"],
                  ["reason", "Reason"], ["staffName", "Awarded By"], ["staffRole", "Role"],
                ].map(([col, label]) => (
                  <Th key={col} col={col} label={label} sort={sort} onSort={toggleSort} />
                ))}
              </tr>
            </thead>
            <tbody className="divide-y bg-white">
              {sortedRows.map((r) => (
                <tr key={r.id} className="hover:bg-gray-50">
                  <td className="px-3 py-2 whitespace-nowrap text-xs text-gray-500">
                    {new Date(r.date).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" })}
                  </td>
                  <td className="px-3 py-2">
                    <span className="text-xs font-medium px-1.5 py-0.5 rounded" style={{ backgroundColor: `${TEAM_COLORS[r.house]}22`, color: TEAM_COLORS[r.house] }}>
                      {r.house}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-right font-bold text-blue-600">+{r.points}</td>
                  <td className="px-3 py-2 max-w-md text-gray-600">{r.reason || "—"}</td>
                  <td className="px-3 py-2">{r.staffName}</td>
                  <td className="px-3 py-2 text-xs capitalize text-gray-400">{r.staffRole.replace("_", " ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {sortedRows.length === 0 && (
            <p className="text-center text-gray-400 py-8">
              {search || houseFilter.length > 0 ? "No entries match these filters." : "No house points in this period."}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
