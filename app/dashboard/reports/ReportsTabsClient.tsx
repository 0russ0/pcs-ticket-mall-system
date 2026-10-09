"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import GoldenBulldogReportClient from "../golden-bulldog/report/GoldenBulldogReportClient";
import HousePointsReportClient from "./HousePointsReportClient";

type Tab = "house-points" | "bulldogs";

const TABS: { value: Tab; label: string; emoji: string }[] = [
  { value: "house-points", label: "House Points", emoji: "🏠" },
  { value: "bulldogs", label: "Golden Bulldogs", emoji: "🐾" },
];

export default function ReportsTabsClient() {
  const searchParams = useSearchParams();
  const initialTab: Tab = searchParams.get("tab") === "bulldogs" ? "bulldogs" : "house-points";
  const [tab, setTab] = useState<Tab>(initialTab);

  return (
    <div className="space-y-4">
      <div className="flex gap-1.5 overflow-x-auto">
        {TABS.map((t) => (
          <button
            key={t.value}
            onClick={() => setTab(t.value)}
            className={`px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap border transition-colors ${
              tab === t.value ? "bg-blue-600 text-white border-blue-600" : "bg-white text-gray-700 border-gray-300 hover:border-blue-400"
            }`}
          >
            {t.emoji} {t.label}
          </button>
        ))}
      </div>

      {tab === "house-points" && <HousePointsReportClient />}
      {tab === "bulldogs" && <GoldenBulldogReportClient />}
    </div>
  );
}
