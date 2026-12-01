"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState, Suspense } from "react";
import { searchApi } from "@/api.client";
import MetadataCard from "@/components/search/MetadataCard";

const MONTH_ORDER = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

// 🎯 Core Search Results Content
function SearchContent() {
  const params = useSearchParams();
  const q = params.get("q") || "";
  const mode = params.get("mode") || "hybrid";

  const [results, setResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!q) {
      setLoading(false);
      return;
    }

    setLoading(true);

    searchApi
      .search({ q, mode, limit: 10 })
      .then((r) => {
        const sorted = [...r.data.results].sort((a, b) => {
          if (a.year !== b.year) return b.year - a.year;
          return MONTH_ORDER.indexOf(a.month) - MONTH_ORDER.indexOf(b.month);
        });

        setResults(sorted);
      })
      .catch((err) => console.error("Search API Error:", err))
      .finally(() => setLoading(false));
  }, [q, mode]);

  return (
    <div className="max-w-4xl mx-auto py-10 px-6">
      <h1 className="text-2xl font-bold mb-6">
        Search Results for: <span className="text-brand-600">{q || "None"}</span>
      </h1>

      {loading ? (
        <p className="text-gray-400">Loading...</p>
      ) : results.length === 0 ? (
        <p className="text-gray-400">No results found.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {results.map((item) => (
            <MetadataCard
              key={
                item.id ??
                item.slug ??
                `${item.producer}-${item.year}-${item.month}`
              }
              item={item}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// 🎯 Main Export Wrapped in Suspense to Prevent Next.js Compilation Crashes
export default function SearchPage() {
  return (
    <Suspense fallback={<div className="max-w-4xl mx-auto py-10 px-6 text-gray-400">Loading Search Workspace...</div>}>
      <SearchContent />
    </Suspense>
  );
}



