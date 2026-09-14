"use client";

import { useState } from "react";

type Student = { id: number; firstName: string; lastName: string; grade: string; homeroom: string; totalPoints: number };
type Product = { id: number; name: string; pointsCost: number; category: string; isActive: boolean; inventoryLimit: number | null; inventoryAvailable: number | null };
type CartLine = { product: Product; quantity: number };

export default function StudentShopModal({
  student,
  allProducts,
  onClose,
  onComplete,
}: {
  student: Student;
  allProducts: Product[];
  onClose: () => void;
  onComplete: (studentId: number, remainingPoints: number) => void;
}) {
  const [productSearch, setProductSearch] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ items: string; total: number; remaining: number } | null>(null);

  const activeProducts = allProducts.filter((p) => p.isActive);
  const productMatches = productSearch.length > 1
    ? activeProducts.filter((p) => p.name.toLowerCase().includes(productSearch.toLowerCase())).slice(0, 8)
    : [];

  function addToCart(p: Product) {
    setProductSearch("");
    setCart((prev) => {
      const existing = prev.find((l) => l.product.id === p.id);
      if (existing) {
        return prev.map((l) => (l.product.id === p.id ? { ...l, quantity: l.quantity + 1 } : l));
      }
      return [...prev, { product: p, quantity: 1 }];
    });
  }

  function setQuantity(productId: number, quantity: number) {
    if (quantity < 1) {
      setCart((prev) => prev.filter((l) => l.product.id !== productId));
      return;
    }
    setCart((prev) => prev.map((l) => (l.product.id === productId ? { ...l, quantity } : l)));
  }

  const total = cart.reduce((sum, l) => sum + l.product.pointsCost * l.quantity, 0);
  const overBudget = total > student.totalPoints;
  const overStock = cart.some((l) => l.product.inventoryLimit !== null && l.quantity > (l.product.inventoryAvailable ?? 0));

  async function submit() {
    if (cart.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/walk-up-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          student_id: student.id,
          items: cart.map((l) => ({ product_id: l.product.id, quantity: l.quantity })),
          notes: notes.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Something went wrong."); return; }
      setSuccess({ items: cart.map((l) => `${l.quantity}× ${l.product.name}`).join(", "), total, remaining: data.student.totalPoints });
      onComplete(student.id, data.student.totalPoints);
      setTimeout(onClose, 1800);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto">
        <div className="flex items-center gap-3 px-6 pt-5 pb-4 border-b sticky top-0 bg-white">
          <div>
            <h2 className="text-xl font-bold">🛍️ {student.firstName} {student.lastName}</h2>
            <p className="text-xs text-gray-500">Gr {student.grade} · {student.homeroom} · {student.totalPoints} pts available</p>
          </div>
          <button onClick={onClose} className="ml-auto text-gray-400 hover:text-gray-600 text-2xl leading-none">&times;</button>
        </div>

        {success ? (
          <div className="px-6 py-10 text-center">
            <p className="text-xl font-bold text-green-600">✅ Sale Complete</p>
            <p className="text-gray-600 text-sm mt-2">{success.items}</p>
            <p className="text-gray-500 text-sm mt-1">{success.total} pts deducted — {success.remaining} pts remaining.</p>
          </div>
        ) : (
          <div className="px-6 py-4 space-y-4">
            {error && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg p-3">{error}</p>}

            <div className="relative">
              <input
                className="input w-full"
                placeholder="Search store item…"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                autoFocus
              />
              {productMatches.length > 0 && (
                <div className="absolute z-10 left-0 right-0 mt-1 bg-white border rounded-lg shadow-lg max-h-48 overflow-y-auto">
                  {productMatches.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => addToCart(p)}
                      className="w-full text-left px-3 py-2 hover:bg-blue-50 text-sm flex justify-between"
                    >
                      <span>{p.name}</span>
                      <span className="text-blue-600 font-medium">{p.pointsCost} pts</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {cart.length === 0 && <p className="text-sm text-gray-400">No items marked yet.</p>}
            {cart.length > 0 && (
              <div className="divide-y border rounded-lg overflow-hidden">
                {cart.map((l) => {
                  const outOfStock = l.product.inventoryLimit !== null && l.quantity > (l.product.inventoryAvailable ?? 0);
                  return (
                    <div key={l.product.id} className="flex items-center gap-2 px-3 py-2 text-sm bg-white">
                      <span className="flex-1 min-w-0 truncate">{l.product.name}</span>
                      {outOfStock && <span className="text-xs text-red-600 font-medium">Not enough stock</span>}
                      <div className="flex items-center gap-1">
                        <button type="button" onClick={() => setQuantity(l.product.id, l.quantity - 1)} className="w-7 h-7 rounded bg-gray-100 hover:bg-gray-200 font-bold">−</button>
                        <span className="w-6 text-center">{l.quantity}</span>
                        <button type="button" onClick={() => setQuantity(l.product.id, l.quantity + 1)} className="w-7 h-7 rounded bg-gray-100 hover:bg-gray-200 font-bold">+</button>
                      </div>
                      <span className="w-16 text-right font-medium text-blue-600">{l.product.pointsCost * l.quantity} pts</span>
                    </div>
                  );
                })}
              </div>
            )}

            <input
              className="input w-full"
              placeholder="Optional note (e.g. Fall pop-up shop)…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />

            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-500">Total</span>
              <span className={`text-lg font-bold ${overBudget ? "text-red-600" : "text-blue-600"}`}>{total} pts</span>
            </div>
            {overBudget && <p className="text-sm text-red-600">{student.firstName} only has {student.totalPoints} pts available.</p>}
            {overStock && <p className="text-sm text-red-600">One or more items don&apos;t have enough stock for the quantity selected.</p>}

            <div className="flex gap-3 pt-1">
              <button type="button" onClick={onClose} className="btn btn-secondary flex-1">Cancel</button>
              <button
                onClick={submit}
                disabled={busy || cart.length === 0 || overBudget || overStock}
                className="btn btn-primary flex-1"
              >
                {busy ? "Completing sale…" : "Complete Sale"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
