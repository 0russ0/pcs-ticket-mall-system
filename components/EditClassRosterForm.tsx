"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Student = { id: number; firstName: string; lastName: string; grade: string; homeroom: string };

export default function EditClassRosterForm({
  classId,
  initialStudents,
  allStudents,
}: {
  classId: number;
  initialStudents: Student[];
  allStudents: Student[];
}) {
  const router = useRouter();
  const [students, setStudents] = useState(initialStudents);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function patch(body: object) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/classes/${classId}/roster`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Something went wrong."); return; }
      setStudents(data.students);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  function removeStudent(s: Student) {
    if (!window.confirm(`Remove ${s.firstName} ${s.lastName} from this class roster?`)) return;
    patch({ removeStudentIds: [s.id] });
  }

  const enrolledIds = new Set(students.map((s) => s.id));
  const matches = search.length > 1
    ? allStudents.filter((s) => !enrolledIds.has(s.id) && `${s.firstName} ${s.lastName} ${s.homeroom} ${s.grade}`.toLowerCase().includes(search.toLowerCase())).slice(0, 8)
    : [];

  return (
    <div className="space-y-4">
      {error && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg p-3">{error}</p>}

      <div className="card space-y-3">
        <h2 className="font-bold">Students ({students.length})</h2>
        <div className="flex flex-wrap gap-1.5">
          {students.map((s) => (
            <span key={s.id} className="inline-flex items-center gap-1 text-xs bg-blue-100 text-blue-800 rounded-full px-2.5 py-1">
              {s.firstName} {s.lastName}
              <button
                type="button"
                disabled={busy}
                onClick={() => removeStudent(s)}
                className="hover:text-red-600 transition-colors font-bold leading-none"
                title={`Remove ${s.firstName} ${s.lastName}`}
              >
                ×
              </button>
            </span>
          ))}
          {students.length === 0 && <p className="text-sm text-gray-400">No students yet.</p>}
        </div>
        <div className="relative">
          <input
            className="input"
            placeholder="Add a student by name…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {matches.length > 0 && (
            <div className="absolute z-10 left-0 right-0 mt-1 bg-white border rounded-lg shadow-lg max-h-48 overflow-y-auto">
              {matches.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  disabled={busy}
                  onClick={() => { patch({ addStudentIds: [s.id] }); setSearch(""); }}
                  className="w-full text-left px-3 py-2 hover:bg-blue-50 text-sm"
                >
                  {s.lastName}, {s.firstName} <span className="text-gray-400">· Gr {s.grade} · {s.homeroom}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
