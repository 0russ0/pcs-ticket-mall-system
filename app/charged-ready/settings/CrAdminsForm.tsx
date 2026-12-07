"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Grant = { id: number; name: string; email: string };

export default function CrAdminsForm({ initialGrants }: { initialGrants: Grant[] }) {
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
      const res = await fetch("/api/charged-ready/admins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error || "Failed to add.");
      else {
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
      await fetch(`/api/charged-ready/admins/${id}`, { method: "DELETE" });
      setGrants((prev) => prev.filter((g) => g.id !== id));
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="card space-y-3">
      <div>
        <h2 className="font-bold">C&amp;R admins</h2>
        <p className="text-xs text-gray-500 mt-1">
          Staff listed here keep everything they already have in Bulldog Bank and also get the Charged &amp; Ready
          pages. Admins always have access. Changes apply right away — no sign-out needed.
        </p>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      {grants.length === 0 ? (
        <p className="text-sm text-gray-400 italic">No C&amp;R admins yet.</p>
      ) : (
        <ul className="divide-y">
          {grants.map((g) => (
            <li key={g.id} className="py-2 flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">{g.name}</p>
                <p className="text-xs text-gray-400">{g.email}</p>
              </div>
              <button onClick={() => handleRemove(g.id)} disabled={submitting} className="text-xs text-red-500 hover:text-red-700 font-medium">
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
        <button onClick={handleAdd} disabled={submitting} className="btn btn-secondary">
          Add
        </button>
      </div>
    </div>
  );
}
