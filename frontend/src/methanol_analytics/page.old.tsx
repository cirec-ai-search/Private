"use client";

import { useState, useEffect, useRef } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { BarChart3, RefreshCw, Landmark, Calendar } from "lucide-react";
import toast from "react-hot-toast";
import { api } from "@/api.client";

const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

interface BalanceRecord {
  id: string;
  producer: string;
  region: string;
  year: number;
  month: string;
  production: number;
  exports: number;
  domestic_sales: number;
  product_balance: number;
}

export default function MethanolAnalyticsDesk() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const [company, setCompany] = useState(searchParams.get("q") || "Akron");
  const [targetYear, setTargetYear] = useState(searchParams.get("year") || "2025");
  const [records, setRecords] = useState<BalanceRecord[]>([]);
  const [loading, setLoading] = useState(false);

  const activeRequestRef = useRef<AbortController | null>(null);

  const loadMethanolBalances = async (producerName: string, yearVal: string) => {
    if (!producerName.trim()) return;

    if (activeRequestRef.current) activeRequestRef.current.abort();
    const controller = new AbortController();
    activeRequestRef.current = controller;

    setLoading(true);
    try {
      let url = `/api/methanol/search?producer=${encodeURIComponent(producerName.trim())}`;
      if (yearVal && yearVal !== "all") {
        url += `&year=${yearVal}`;
      }

      console.log(`📡 Querying Vector Balances Matrix: ${url}`);
      const res = await api.get(url, { signal: controller.signal });
      const rawResults = res.data?.results || [];
      
      console.log("👉 RAW API DATA LOOKS LIKE THIS:", rawResults);
      
      const mergedMap: { [key: string]: BalanceRecord } = {};
      const seenTexts = new Set<string>();
      
      rawResults.forEach((row: any) => {
        // 1. Strict Filter Guard: Ensure result belongs to the searched company
        const rowProducer = (row.producer || "").toLowerCase();
        const searchTarget = producerName.trim().toLowerCase();
        if (!rowProducer.includes(searchTarget)) return;

        // 2. Deduplication Guard: Ignore duplicate entries from vector retrieval
        if (row.text) {
          if (seenTexts.has(row.text)) return;
          seenTexts.add(row.text);
        }

        // 3. Filter out annual summaries to preserve clean monthly layout rows
        if (row.frequency === "annual") return;

        const key = `${row.year}-${row.month}`;
        
        // 4. Extract direct numerical fields provided by pre-parsed backend values
        const prodVal = Number(row.production) || 0;
        const expVal = Number(row.exports) || 0;
        const salesVal = Number(row.domestic_sales) || 0;
        const capVal = Number(row.product_balance) || 0;

        if (!mergedMap[key]) {
          mergedMap[key] = {
            id: row.id,
            producer: row.producer,
            region: row.region,
            year: row.year,
            month: row.month,
            production: prodVal,
            exports: expVal,
            domestic_sales: salesVal,
            product_balance: capVal
          };
        } else {
          // Keep non-zero values or aggregate multi-source metric sets securely
          if (prodVal !== 0) mergedMap[key].production = prodVal;
          if (expVal !== 0) mergedMap[key].exports = expVal;
          if (salesVal !== 0) mergedMap[key].domestic_sales = salesVal;
          if (capVal !== 0) mergedMap[key].product_balance = capVal;
        }
      });

      // 5. Convert consolidated monthly map back into a sorted ledger array
      const sortedResults = Object.values(mergedMap).sort((a, b) => {
        if (a.year !== b.year) return a.year - b.year;
        return MONTHS.indexOf(a.month) - MONTHS.indexOf(b.month);
      });

      setRecords(sortedResults);
    } catch (err: any) {
      if (err.name === "CanceledError" || err.name === "AbortError") return;
      console.error(err);
      toast.error("Failed to query matrix records from ChromaDB.");
    } finally {
      if (activeRequestRef.current === controller) setLoading(false);
    }
  };

  useEffect(() => {
    const q = searchParams.get("q") || "Akron";
    const yr = searchParams.get("year") || "2025";
    setCompany(q);
    setTargetYear(yr);
    loadMethanolBalances(q, yr);

    return () => {
      if (activeRequestRef.current) activeRequestRef.current.abort();
    };
  }, [searchParams]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    router.push(`/methanol_analytics?q=${encodeURIComponent(company.trim())}&year=${targetYear}`);
  };

  return (
    <div className="max-w-6xl mx-auto py-10 px-6 bg-slate-50 min-h-screen text-slate-800">
      {/* Header */}
      <div className="flex items-center gap-3 mb-8">
        <BarChart3 className="text-emerald-500" size={28} />
        <h1 className="text-2xl font-black text-slate-900 tracking-tight">
          Methanol Material Balances Desk
        </h1>
      </div>

      {/* Search Filter Controls */}
      <form onSubmit={handleSearchSubmit} className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-wrap items-center gap-4 mb-8 border-solid">
        <div className="flex items-center gap-2 border border-slate-200 rounded-lg px-3 py-2 flex-1 min-w-[200px] border-solid bg-slate-50">
          <Landmark className="text-slate-400" size={16} />
          <input
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            placeholder="Producer (Akron, SIBUR, Tomet)..."
            className="w-full bg-transparent text-sm outline-none border-none text-slate-900 focus:ring-0"
          />
        </div>

        <div className="flex items-center gap-2 border border-slate-200 rounded-lg px-3 py-2 w-36 border-solid bg-slate-50">
          <Calendar className="text-slate-400" size={16} />
          <select
            value={targetYear}
            onChange={(e) => setTargetYear(e.target.value)}
            className="w-full bg-transparent text-sm outline-none border-none text-slate-900 font-bold focus:ring-0 cursor-pointer"
          >
            <option value="2026">2026 Ledger</option>
            <option value="2025">2025 Ledger</option>
            <option value="2024">2024 Ledger</option>
            <option value="all">All Years</option>
          </select>
        </div>

        <button type="submit" className="bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-sm px-6 py-2.5 rounded-lg transition-colors border-none cursor-pointer">
          Query Matrix
        </button>
      </form>

      {/* Loading Block */}
      {loading && (
        <div className="flex flex-col items-center justify-center py-20 gap-3 text-slate-500">
          <RefreshCw className="animate-spin text-emerald-500" size={28} />
          <span className="text-sm font-medium">Scanning multi-variable matrix nodes inside ChromaDB...</span>
        </div>
      )}

      {/* Data Presentation Grid */}
      {!loading && records.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden border-solid">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm text-slate-700">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wider text-xs">
                  <th className="px-6 py-4">Interval Month / Year</th>
                  <th className="px-6 py-4 text-right">Production</th>
                  <th className="px-6 py-4 text-right">Exports</th>
                  <th className="px-6 py-4 text-right">Domestic Sales</th>
                  {/* 🟢 UPDATED COLUMN NAME */}
                  <th className="px-6 py-4 text-right">Product Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                {records.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-6 py-4 font-bold text-slate-900">
                      {row.month} {row.year}
                    </td>
                    <td className={`px-6 py-4 text-right font-mono ${row.production !== 0 ? 'text-blue-600 font-bold' : 'text-slate-400'}`}>
                      {row.production !== 0 ? `${row.production.toFixed(3)} kt` : "—"}
                    </td>
                    <td className={`px-6 py-4 text-right font-mono ${row.exports !== 0 ? 'text-amber-600 font-bold' : 'text-slate-400'}`}>
                      {row.exports !== 0 ? `${row.exports.toFixed(3)} kt` : "—"}
                    </td>
                    <td className={`px-6 py-4 text-right font-mono ${row.domestic_sales !== 0 ? 'text-emerald-600 font-bold' : 'text-slate-400'}`}>
                      {row.domestic_sales !== 0 ? `${row.domestic_sales.toFixed(3)} kt` : "—"}
                    </td>
                    {/* 🟢 RENDER SIGNED VALUES (ALLOW NEGATIVES) */}
                    <td className={`px-6 py-4 text-right font-mono ${row.product_balance !== 0 ? 'text-purple-600 font-bold' : 'text-slate-400'}`}>
                      {row.product_balance !== 0 ? `${row.product_balance.toFixed(3)} kt` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="bg-slate-50 px-6 py-3 border-t border-slate-100 text-xs text-slate-500 font-medium border-solid">
            Showing unified data matrices aggregated from local fields.
          </div>
        </div>
      )}

      {/* Fallback Empty Block */}
      {!loading && records.length === 0 && (




