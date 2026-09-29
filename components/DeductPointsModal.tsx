"use client";

import { useState } from "react";

type Student = { id: number; firstName: string; lastName: string; totalPoints: number };

export default function DeductPointsModal({
  student,
  onClose,
  onSuccess,
}: {
  student: Student;
  onClose: () => void;
  onSuccess: (newTotal: number) => void;
}) {
  const [points, setPoints] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const pts = Number(points);
    if (!Number.isInteger(pts) || pts < 1) {
      setError("Enter a whole number of points.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/points/deduct", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ student_id: student.id, points: pts, reason: reason.trim() || undefined }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Something went wrong.");
        return;
      }
      onSuccess(data.totalPoints);
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm">
        <div className="flex items-center gap-3 px-6 pt-5 pb-4 border-b">
          <div>
            <h2 className="text-xl font-bold">➖ Deduct Points</h2>
            <p className="text-xs text-gray-500">{student.firstName} {student.lastName} · {student.totalPoints} pts available</p>
          </div>
          <button onClick={onClose} className="ml-auto text-gray-400 hover:text-gray-600 text-2xl leading-none">&times;</button>
        </div>

        <form onSubmit={handleSubmit} className="px-6 py-4 space-y-4">
          {error && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg p-3">{error}</p>}

          <div>
            <label className="block text-sm font-medium mb-1">Points to deduct</label>
            <input
              type="number"
              min={1}
              max={student.totalPoints}
              className="input w-full"
              value={points}
              onChange={(e) => setPoints(e.target.value)}
              autoFocus
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Reason (optional)</label>
            <input
              className="input w-full"
              placeholder="e.g. Friendship bracelet from the classroom shop"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>

          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose} className="btn btn-secondary flex-1">Cancel</button>
            <button
              type="submit"
              disabled={submitting}
              className="btn btn-primary flex-1 bg-red-500 hover:bg-red-600"
            >
              {submitting ? "Deducting…" : "Deduct Points"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
