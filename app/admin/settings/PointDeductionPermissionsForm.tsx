"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Grant = { id: number; staffId: number; name: string; email: string };

export default function PointDeductionPermissionsForm({
  initialGrants,
}: {
  initialGrants: Grant[];
}) {
  const router = useRouter();
  const [grants, setGrants] = useState(initialGrants);
  const [newEmail, setNewEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleAdd() {
    const email = newEmail.trim().toLowerCase();
    if (!email || !email.includes("@")) {
      setError("Enter a valid email address.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/point-deduction-permissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to add permission.");
      } else {
        setGrants((prev) => [...prev, data]);
        setNewEmail("");
        router.refresh();
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRemove(id: number) {
    setSubmitting(true);
    try {
      await fetch(`/api/point-deduction-permissions/${id}`, { method: "DELETE" });
      setGrants((prev) => prev.filter((g) => g.id !== id));
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="card space-y-3">
      <div>
        <h2 className="font-bold">Point Deduction Permissions</h2>
        <p className="text-xs text-gray-500 mt-1">
          Teachers listed here can deduct points from their own students&apos; balances — for a teacher running their
          own in-classroom shop, outside the official Store. This never lowers a student&apos;s lifetime total or
          house standing, only their spendable balance.
        </p>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      {grants.length === 0 ? (
        <p className="text-sm text-gray-400 italic">No teachers granted this yet.</p>
      ) : (
        <ul className="divide-y">
          {grants.map((g) => (
            <li key={g.id} className="py-2 flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">{g.name}</p>
                <p className="text-xs text-gray-400">{g.email}</p>
              </div>
              <button
                onClick={() => handleRemove(g.id)}
                disabled={submitting}
                className="text-xs text-red-500 hover:text-red-700 font-medium"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex gap-2">
        <input
          className="input flex-1"
          type="email"
          placeholder="teacher@providentcharterschool.org"
          value={newEmail}
          onChange={(e) => setNewEmail(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleAdd()}
        />
        <button
          onClick={handleAdd}
          disabled={submitting}
          className="btn btn-secondary"
        >
          Add
        </button>
      </div>
    </div>
  );
}
