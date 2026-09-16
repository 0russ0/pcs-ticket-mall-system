"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useCart } from "@/components/CartContext";
import { proxiedImageUrl } from "@/lib/image";

type WishlistItem = {
  id: number;
  productId: number;
  product: {
    id: number;
    name: string;
    description: string | null;
    pointsCost: number;
    category: string;
    imageUrl: string | null;
    isActive: boolean;
    inventoryLimit: number | null;
    inventoryAvailable: number | null;
  };
};

export default function WishlistClient({ studentPoints }: { studentPoints: number }) {
  const [items, setItems] = useState<WishlistItem[] | null>(null);
  const { addItem } = useCart();
  const [added, setAdded] = useState<number | null>(null);

  useEffect(() => {
    fetch("/api/wishlist").then((r) => r.json()).then(setItems);
  }, []);

  async function remove(productId: number) {
    setItems((prev) => prev?.filter((i) => i.productId !== productId) ?? null);
    await fetch(`/api/wishlist/${productId}`, { method: "DELETE" });
  }

  function handleAdd(item: WishlistItem) {
    addItem({
      productId: item.product.id,
      name: item.product.name,
      pointsCost: item.product.pointsCost,
      imageUrl: item.product.imageUrl,
      quantity: 1,
      inventoryLimit: item.product.inventoryLimit,
      inventoryAvailable: item.product.inventoryAvailable,
    });
    setAdded(item.product.id);
    setTimeout(() => setAdded(null), 1200);
  }

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h1 className="text-2xl font-bold">❤️ Wish List</h1>
        <Link href="/store" className="text-sm text-blue-600 hover:underline font-medium">← Back to Store</Link>
      </div>
      <p className="text-sm text-gray-600">
        You have <span className="font-bold text-blue-600">{studentPoints}</span> points to spend.
      </p>

      {items === null && <p className="text-gray-400 text-center py-12">Loading…</p>}

      {items !== null && items.length === 0 && (
        <div className="card text-center space-y-3">
          <p className="text-gray-500">Nothing on your wish list yet.</p>
          <p className="text-sm text-gray-400">Tap the 🤍 on any item in the store to start saving up for it.</p>
          <Link href="/store" className="btn btn-primary">Browse the Store</Link>
        </div>
      )}

      {items !== null && items.length > 0 && (
        <div className="space-y-3">
          {items.map((item) => {
            const p = item.product;
            const outOfStock = p.inventoryLimit !== null && (p.inventoryAvailable ?? 0) <= 0;
            const canAfford = studentPoints >= p.pointsCost;
            const pct = Math.min(100, Math.round((studentPoints / p.pointsCost) * 100));
            const stillNeeded = Math.max(0, p.pointsCost - studentPoints);

            return (
              <div key={item.id} className="card flex gap-3">
                <div className="w-16 h-16 bg-gray-100 rounded-lg flex items-center justify-center overflow-hidden shrink-0">
                  {p.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={proxiedImageUrl(p.imageUrl)!} alt={p.name} className="object-cover w-full h-full" />
                  ) : (
                    <span className="text-2xl">🎁</span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-sm">{p.name}</p>
                    <button onClick={() => remove(p.id)} className="text-gray-400 hover:text-red-500 text-sm shrink-0" title="Remove from Wish List">
                      🗑
                    </button>
                  </div>
                  {!p.isActive && (
                    <p className="text-xs text-red-600 mt-1">No longer available in the store.</p>
                  )}
                  {p.isActive && (
                    <>
                      <p className="text-xs text-gray-400 mt-0.5">{p.pointsCost} pts</p>
                      <div className="w-full bg-gray-100 rounded-full h-2 mt-2 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${canAfford ? "bg-green-500" : "bg-blue-500"}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <p className="text-xs mt-1">
                        {canAfford ? (
                          <span className="text-green-600 font-medium">🎉 You can afford this!</span>
                        ) : (
                          <span className="text-gray-500">{stillNeeded} more point{stillNeeded !== 1 ? "s" : ""} to go</span>
                        )}
                      </p>
                      {outOfStock ? (
                        <span className="text-xs text-red-600 mt-2 inline-block">Out of stock</span>
                      ) : (
                        <button
                          onClick={() => handleAdd(item)}
                          disabled={!canAfford}
                          className="btn btn-secondary text-xs mt-2 disabled:opacity-50"
                        >
                          {added === p.id ? "Added ✓" : "Add to Cart"}
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
