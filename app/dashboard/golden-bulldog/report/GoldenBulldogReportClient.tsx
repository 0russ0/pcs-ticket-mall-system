"use client";

import { useState, useEffect, useCallback, useMemo } from "react";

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

type BulldogRow = {
  id: number; observedDate: string; studentName: string; grade: string;
  homeroom: string; team: string; category: string; description: string; awardedBy: string;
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

export default function GoldenBulldogReportClient() {
  const [period, setPeriod] = useState("month");
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<BulldogRow[]>([]);
  const [sort, setSort] = useState<[string, "asc" | "desc"]>(["observedDate", "desc"]);

  const since = useMemo(() => getSince(period), [period]);
  const sinceParam = since ? `?since=${encodeURIComponent(since)}` : "";
  const periodLabel = PERIODS.find((p) => p.value === period)?.label ?? period;

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await fetch(`/api/admin/reports/bulldogs${sinceParam}`).then((r) => r.json());
      setData(rows);
    } finally {
      setLoading(false);
    }
  }, [sinceParam]);

  useEffect(() => { fetchData(); }, [fetchData]);

  function toggleSort(col: string) {
    setSort((prev) => (prev[0] === col && prev[1] === "asc" ? [col, "desc"] : [col, "asc"]));
  }

  const sortedRows = useMemo(() => {
    const [col, dir] = sort;
    return [...data].sort((a, b) => {
      const av = (a as unknown as Record<string, unknown>)[col] ?? "";
      const bv = (b as unknown as Record<string, unknown>)[col] ?? "";
      const cmp = typeof av === "number" && typeof bv === "number" ? av - bv : String(av).localeCompare(String(bv));
      return dir === "asc" ? cmp : -cmp;
    });
  }, [data, sort]);

  function exportCSV() {
    const headers = ["ID", "Date", "Student", "Grade", "Homeroom", "House Team", "Category", "Description", "Awarded By"];
    const rows = data.map((r) => [r.id, r.observedDate, r.studentName, r.grade, r.homeroom, r.team, r.category, r.description, r.awardedBy]);
    downloadCSV(`golden-bulldogs-${period}.csv`, toCSV(headers, rows));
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
        <button
          onClick={exportCSV}
          disabled={loading}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-green-600 text-white text-sm font-semibold hover:bg-green-700 disabled:opacity-50 transition-colors"
        >
          ⬇ Export CSV
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="card text-center py-3">
          <p className="text-2xl font-bold text-amber-600">{data.length.toLocaleString()}</p>
          <p className="text-xs text-gray-500 mt-0.5">Total Awarded ({periodLabel})</p>
        </div>
        <div className="card text-center py-3">
          <p className="text-2xl font-bold text-amber-600">{new Set(data.map((r) => r.studentName)).size.toLocaleString()}</p>
          <p className="text-xs text-gray-500 mt-0.5">Unique Students</p>
        </div>
      </div>

      {loading && <p className="text-center text-gray-400 py-12">Loading…</p>}

      {!loading && (
        <div className="overflow-x-auto rounded-xl border">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 border-b">
              <tr>
                {[
                  ["observedDate", "Date"], ["studentName", "Student"], ["grade", "Gr"],
                  ["homeroom", "Homeroom"], ["team", "House"], ["category", "Category"],
                  ["description", "Description"], ["awardedBy", "Awarded By"],
                ].map(([col, label]) => (
                  <Th key={col} col={col} label={label} sort={sort} onSort={toggleSort} />
                ))}
              </tr>
            </thead>
            <tbody className="divide-y bg-white">
              {sortedRows.map((r) => (
                <tr key={r.id} className="hover:bg-gray-50">
                  <td className="px-3 py-2 whitespace-nowrap">{r.observedDate}</td>
                  <td className="px-3 py-2 font-medium">{r.studentName}</td>
                  <td className="px-3 py-2 text-center">{r.grade}</td>
                  <td className="px-3 py-2">{r.homeroom}</td>
                  <td className="px-3 py-2 text-xs">{r.team}</td>
                  <td className="px-3 py-2">{r.category}</td>
                  <td className="px-3 py-2 max-w-xs truncate text-gray-600">{r.description}</td>
                  <td className="px-3 py-2">{r.awardedBy}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.length === 0 && <p className="text-center text-gray-400 py-8">No Golden Bulldogs in this period.</p>}
        </div>
      )}
    </div>
  );
}
