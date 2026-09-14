"use client";

import { useState, useEffect } from "react";
import StudentShopModal from "./StudentShopModal";

type Student = { id: number; firstName: string; lastName: string; grade: string; homeroom: string; totalPoints: number };
type Product = { id: number; name: string; pointsCost: number; category: string; isActive: boolean; inventoryLimit: number | null; inventoryAvailable: number | null };

export default function WalkUpRoster({ homerooms, allProducts }: { homerooms: string[]; allProducts: Product[] }) {
  const [homeroom, setHomeroom] = useState("");
  const [roster, setRoster] = useState<Student[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [searchResults, setSearchResults] = useState<Student[]>([]);
  const [shopStudent, setShopStudent] = useState<Student | null>(null);

  useEffect(() => {
    if (!homeroom) { setRoster([]); return; }
    setLoading(true);
    fetch(`/api/students?homeroom=${encodeURIComponent(homeroom)}`)
      .then((r) => r.json())
      .then((data: Student[]) => setRoster(data))
      .finally(() => setLoading(false));
  }, [homeroom]);

  useEffect(() => {
    if (search.trim().length < 2) { setSearchResults([]); return; }
    const t = setTimeout(() => {
      fetch(`/api/students/search?q=${encodeURIComponent(search)}`)
        .then((r) => r.json())
        .then(setSearchResults);
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  function updatePoints(studentId: number, remainingPoints: number) {
    setRoster((prev) => prev.map((s) => (s.id === studentId ? { ...s, totalPoints: remainingPoints } : s)));
    setSearchResults((prev) => prev.map((s) => (s.id === studentId ? { ...s, totalPoints: remainingPoints } : s)));
  }

  return (
    <div className="space-y-4">
      <div className="card space-y-3">
        <div className="flex items-center gap-3">
          <label className="text-sm font-medium whitespace-nowrap">Homeroom:</label>
          <select className="input flex-1" value={homeroom} onChange={(e) => setHomeroom(e.target.value)}>
            <option value="">— Select a homeroom —</option>
            {homerooms.map((h) => (
              <option key={h} value={h}>{h}</option>
            ))}
          </select>
        </div>
        <p className="text-xs text-gray-500">Or search for a student directly, regardless of homeroom:</p>
        <input
          className="input"
          placeholder="Search student by name…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {searchResults.length > 0 && (
          <div className="divide-y border rounded-lg overflow-hidden">
            {searchResults.map((s) => (
              <RosterRow key={s.id} student={s} onShop={() => setShopStudent(s)} />
            ))}
          </div>
        )}
      </div>

      {loading && <p className="text-center text-gray-500 py-8">Loading roster…</p>}

      {!loading && homeroom && roster.length > 0 && (
        <div className="card divide-y p-0 overflow-hidden">
          {roster.map((s) => (
            <RosterRow key={s.id} student={s} onShop={() => setShopStudent(s)} />
          ))}
        </div>
      )}

      {!loading && homeroom && roster.length === 0 && (
        <p className="text-gray-500 text-center py-8">No students found in {homeroom}.</p>
      )}

      {shopStudent && (
        <StudentShopModal
          student={shopStudent}
          allProducts={allProducts}
          onClose={() => setShopStudent(null)}
          onComplete={updatePoints}
        />
      )}
    </div>
  );
}

function RosterRow({ student, onShop }: { student: Student; onShop: () => void }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3 bg-white">
      <div className="flex-1 min-w-0">
        <p className="font-medium text-sm truncate">{student.lastName}, {student.firstName}</p>
        <p className="text-xs text-gray-400">Gr {student.grade} · {student.homeroom}</p>
      </div>
      <span className="text-sm font-bold text-blue-600">{student.totalPoints} pts</span>
      <button onClick={onShop} className="btn btn-primary text-sm">🛍️ Shop</button>
    </div>
  );
}
