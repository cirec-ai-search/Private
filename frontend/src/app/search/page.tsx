"use client";

import { useSearchParams } from "next/navigation";
import { Layers } from "lucide-react";

export default function SearchPagePlaceholder() {
  const searchParams = useSearchParams();
  const query = searchParams.get("q") || "";

  return (
    <div className="max-w-3xl mx-auto py-16 px-6 bg-slate-50 min-h-screen flex flex-col items-center justify-center text-center">
      <Layers className="text-slate-400 mb-4 animate-pulse" size={48} />
      <h1 className="text-xl font-extrabold text-slate-800 tracking-tight">
        Statistical Balance Desk Gateway
      </h1>
      <p className="text-sm text-slate-500 mt-2 max-w-md leading-relaxed">
        The balance matrix ledger is safely primed and undergoing final environment adjustments. 
        {query && <span> Current target key: <strong className="text-slate-700">&quot;{query}&quot;</strong>.</span>}
      </p>
    </div>
  );
}







