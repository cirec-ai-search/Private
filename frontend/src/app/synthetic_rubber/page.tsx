"use client";

import { useState, useEffect, useMemo } from "react";
import { 
  BarChart3, 
  Download, 
  Layers, 
  MapPin,
  Lock,
  Unlock
} from "lucide-react";
import toast from "react-hot-toast";
import { api } from "@/api.client"; 
import * as XLSX from "xlsx";

interface MonthlyData {
  Jan: number; Feb: number; Mar: number; Apr: number; May: number; 
  Jun: number; Jul: number; Aug: number; Sep: number; Oct: number; 
  Nov: number; Dec: number; Total: number;
}

interface RubberRecord {
  product: string;
  region: string;
  producer: string; 
  periodBlock: number;
  months: MonthlyData;
}

const MONTH_KEYS: (keyof MonthlyData)[] = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun", 
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
];

const LEDGER_YEARS = Array.of(2026, 2025, 2024);

export default function SyntheticRubberDashboard() {
  const [selectedYear, setSelectedYear] = useState<number>(2026);
  const [regionFilter, setRegionFilter] = useState<string>("All");
  const [records, setRecords] = useState<RubberRecord[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [allAvailableRegions, setAllAvailableRegions] = useState<string[]>(["All"]);

  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(false);

  useEffect(() => {
    async function fetchRubberMetrics() {
      setIsLoading(true);
      try {
        const blockQueryValue = (LEDGER_YEARS.indexOf(selectedYear) + 1).toString();
        const queryParams = new URLSearchParams({
          periodBlock: blockQueryValue,
          ...(regionFilter !== "All" && { region: regionFilter }),
        });

        const response = await api.get(`/api/rubber?${queryParams.toString()}`);
        if (response.data?.success) {
          setRecords(response.data.data || []);
        }
      } catch (error) {
        console.error("API link breakdown:", error);
      } finally {
        setIsLoading(false);
      }
    }
    fetchRubberMetrics();
  }, [selectedYear, regionFilter]);

  useEffect(() => {
    async function loadMasterRegionFilterList() {
      try {
        const response = await api.get('/api/rubber?periodBlock=1');
        if (response.data?.success && Array.isArray(response.data.data)) {
          const regions = new Set<string>();
          response.data.data.forEach((r: any) => { if (r.region) regions.add(r.region); });
          setAllAvailableRegions(["All", ...Array.from(regions).sort()]);
        }
      } catch (error) {
        console.error("Failed to compile master filters list:", error);
      }
    }
    loadMasterRegionFilterList();
  }, []);

  const transformedRecords = useMemo(() => {
    if (isLoggedIn) return records;

    return records.map((rec) => ({
      ...rec,
      months: {
        Jan: rec.months?.Jan ?? 0,
        Feb: 0, Mar: 0, Apr: 0, May: 0, Jun: 0,
        Jul: 0, Aug: 0, Sep: 0, Oct: 0, Nov: 0, Dec: 0,
        Total: rec.months?.Jan ?? 0, 
      },
    }));
  }, [records, isLoggedIn]);

  
  const aggregatedTotals = useMemo(() => {
    const totals: Record<string, number> = { Total: 0 };
    MONTH_KEYS.forEach((m) => { totals[m] = 0; });
    
    const totalsRecord = records.find(rec => {
      const isTotalsRow = rec.product.toLowerCase().includes("synthetic rubber totals");
      if (!isTotalsRow) return false;
      
      if (regionFilter === "All") {
        return rec.region.toLowerCase().includes("global") || 
               rec.region.toLowerCase().includes("all") ||
               rec.region.toLowerCase().includes("total");
      } else {
        return rec.region.toLowerCase() === regionFilter.toLowerCase();
      }
    });

    if (totalsRecord && totalsRecord.months) {
      MONTH_KEYS.forEach((m) => { totals[m] = totalsRecord.months[m] || 0.0; });
      totals["Total"] = totalsRecord.months["Total"] || 0.0;
    } else {
      // 🌟 INSTALLED CLEANLY HERE: Straight sum execution mapping across visible rows
    }
    transformedRecords
      .filter(rec => !rec.product.toLowerCase().includes("synthetic rubber total"))
      .forEach(rec => {
        MONTH_KEYS.forEach((m) => { totals[m] += rec.months[m] || 0.0; });
        totals["Total"] += rec.months["Total"] || 0.0;
      });
    return totals;
  }, [records, transformedRecords, regionFilter]);

  const handleExportExcel = () => {
    if (transformedRecords.length === 0) {
      toast.error("No active metrics data grid to export.");
      return;
    }
    const sheetData = transformedRecords.map((rec) => ({
      "Product Category": rec.product,
      "Federal District": rec.region,
      "Producer Name": rec.producer, 
      ...rec.months
    }));
    const worksheet = XLSX.utils.json_to_sheet(sheetData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, `${selectedYear}_Ledger`);
    XLSX.writeFile(workbook, `Synthetic_Rubber_Production_${selectedYear}.xlsx`);
  };

  return (
    <div className="space-y-6 p-6 max-w-7xl mx-auto">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <BarChart3 className="h-6 w-6 text-indigo-600" />
            Synthetic Rubber Production Dashboard
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Live metrics compiled across annual spreadsheet tabs.
          </p>
        </div>

                  <div className="flex items-center gap-3 self-end md:self-auto">
          <button
            onClick={() => {
              setIsLoggedIn(!isLoggedIn);
              toast.success(
                isLoggedIn 
                  ? "Switched to restricted Visitor Sample layout view." 
                  : "Welcome back! Full premium access database rows unlocked."
              );
            }}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold shadow-sm transition-all border ${
              isLoggedIn 
                ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100" 
                : "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100"
            }`}
          >
            {isLoggedIn ? <Unlock className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
            Mode: {isLoggedIn ? "Premium Member" : "Visitor Preview"}
          </button>

          <button
            onClick={handleExportExcel}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 transition-colors"
          >
            <Download className="h-4 w-4" />
            Export Matrix
          </button>
        </div>
      </div>

      {/* FILTER CONTROL PANEL */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1">
            Reporting Calendar Year
          </label>
          <div className="inline-flex rounded-md shadow-sm w-full">
            {LEDGER_YEARS.map((year) => (
              <button
                key={year}
                type="button"
                onClick={() => setSelectedYear(year)}
                className={`flex-1 px-4 py-2 text-sm font-medium border first:rounded-l-lg last:rounded-r-lg transition-colors ${
                  selectedYear === year
                    ? "bg-indigo-50 border-indigo-200 text-indigo-700 z-10"
                    : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                }`}
              >
                {year}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1">
            <MapPin className="h-3 w-3" /> Geographical Territory Filter
          </label>
          <select
            value={regionFilter}
            onChange={(e) => setRegionFilter(e.target.value)}
            className="block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          >
            {allAvailableRegions.map((region) => (
              <option key={region} value={region}>
                {region}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* RE-MAPPED METRIC TABLE DISPLAY GRID */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
                <th className="p-4 min-w-[220px]">Product Category</th>
                <th className="p-4 min-w-[180px]">Federal District</th>
                <th className="p-4 min-w-[160px] text-indigo-600 font-bold">Producer</th>
                {MONTH_KEYS.map((m) => (
                  <th key={m} className="p-3 text-right font-semibold">{m}</th>
                ))}
                <th className="p-4 text-right font-bold text-indigo-950 bg-slate-100/50">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              
              {!isLoading && transformedRecords.length > 0 && (
                <tr className="bg-indigo-600 border-b-2 border-slate-300 font-bold text-white shadow-sm">
                  <td className="p-4 text-white">Synthetic Rubber Totals</td>
                  <td className="p-4 text-xs text-indigo-200 font-medium">Global Aggregated View</td>
                  <td className="p-4 bg-indigo-600/30" />
                  {MONTH_KEYS.map((m) => {
                    const val = aggregatedTotals[m];
                    return (
                      <td key={m} className="p-3 text-right tabular-nums text-white">
                        {!val || val === 0 ? "-" : val.toFixed(3)}
                      </td>
                    );
                  })}
                  <td className="p-4 text-right tabular-nums font-black text-white bg-indigo-700">
                    {aggregatedTotals.Total.toFixed(3)}
                  </td>
                </tr>
              )}

              {isLoading ? (
                <tr>
                  <td colSpan={16} className="p-12 text-center text-slate-400 font-medium animate-pulse">
                    Syncing matrix ledger streams directly from database...
                  </td>
                </tr>
              ) : transformedRecords.length === 0 ? (
                <tr>
                  <td colSpan={16} className="p-12 text-center text-slate-400 italic">
                    No matching ledger metrics discovered.
                  </td>
                </tr>
              ) : (
                Object.entries(
                  transformedRecords
                    .filter((record) => {
                      const name = record.product ? record.product.toLowerCase().trim() : "";
                      return !name.includes("synthetic rubber totals") && !name.includes("synthetic rubber total");
                    })
                    .reduce((groups, record) => {
                      const group = groups[record.product] || [];
                      group.push(record);
                      groups[record.product] = group;
                      return groups;
                    }, {} as Record<string, RubberRecord[]>)
                ).map(([productName, productRecords]) => {
                  
                  const productSubtotals: Record<string, number> = { Total: 0 };
                  MONTH_KEYS.forEach((m) => { productSubtotals[m] = 0; });
                  
                  productRecords.forEach((rec) => {
                    if (rec.months) {
                      MONTH_KEYS.forEach((m) => { productSubtotals[m] += rec.months[m] || 0.0; });
                      productSubtotals["Total"] += rec.months["Total"] || 0.0;
                    }
                  });

                  return (
                    <tr key={productName} style={{ display: "contents" }}>
                      <td colSpan={16} style={{ display: "none" }} />
                      
                      <tr className="bg-slate-100 border-y border-slate-200 font-bold text-slate-900">
                        <td className="p-4 text-indigo-950 font-semibold">{productName} Sub-total</td>
                        <td className="p-4 text-xs text-slate-500 font-medium">All Districts</td>
                        <td className="p-4 bg-slate-100/50" />
                        {MONTH_KEYS.map((m) => {
                          const val = productSubtotals[m];
                          return (
                            <td key={m} className="p-3 text-right tabular-nums text-slate-900">
                              {!val || val === 0 ? "-" : val.toFixed(3)}
                            </td>
                          );
                        })}
                        <td className="p-4 text-right tabular-nums font-black text-indigo-900 bg-indigo-100/50">
                          {productSubtotals.Total.toFixed(3)}
                        </td>
                      </tr>

                      {productRecords.map((rec, idx) => (
                        <tr key={`${productName}-${idx}`} className="hover:bg-slate-50/70 transition-colors border-b border-slate-100">
                          <td className="p-4 pl-8 text-xs text-slate-400 italic font-normal">↳ {rec.product} Detail</td>
                          <td className="p-4 text-slate-700 font-medium text-xs">{rec.region}</td>
                          <td className="p-4 text-indigo-950/70 font-semibold text-xs bg-slate-50/40">{rec.producer}</td>
                          {MONTH_KEYS.map((m) => {
                            const val = rec.months?.[m];
                            return (
                              <td key={m} className="p-3 text-right tabular-nums text-slate-600">
                                {!val || val === 0 ? "-" : val.toFixed(3)}
                              </td>
                            );
                          })}
                          <td className="p-4 text-right tabular-nums font-bold text-indigo-900 bg-indigo-50/10">
                            {rec.months?.Total ? rec.months.Total.toFixed(3) : "0.000"}
                          </td>
                        </tr>
                      ))}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

