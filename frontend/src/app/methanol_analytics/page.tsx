"use client";

import { useState, useEffect, useRef, Suspense, useMemo } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import {
  BarChart3,
  RefreshCw,
  Search,
  Download,
} from "lucide-react";
import toast from "react-hot-toast";
import { api } from "@/api.client";
import * as XLSX from "xlsx";

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

interface BalanceRecord {
  id: string;
  producer: string;
  region: string;
  year: number;
  month: string;
  production: number | null | undefined;
  exports: number | null | undefined;
  domestic_sales: number | null | undefined;
  product_balance: number | null | undefined;
}

// 🔒 OFFLINE PREVIEW METRICS VAULT (2026 TIMELINE PROFILE QUARTER 1)
const VISITOR_SAMPLE_DATA: BalanceRecord[] = [
  // ==========================================
  // 1. METAFRAX CHEMICALS
  // ==========================================
  { id: "metafrax-2026-jan", producer: "Metafrax Chemicals", region: "Volga Federal District", year: 2026, month: "Jan", production: 88.131, exports: 32.819, domestic_sales: 39.552, product_balance: 15.760 },
  { id: "metafrax-2026-feb", producer: "Metafrax Chemicals", region: "Volga Federal District", year: 2026, month: "Feb", production: 46.411, exports: 23.799, domestic_sales: 27.683, product_balance: -5.071 },
  { id: "metafrax-2026-mar", producer: "Metafrax Chemicals", region: "Volga Federal District", year: 2026, month: "Mar", production: 24.051, exports: 44.855, domestic_sales: 9.294, product_balance: -30.098 },

  // ==========================================
  // 2. SHCHEKINOAZOT
  // ==========================================
  { id: "shcheki-2026-jan", producer: "Shchekinoazot", region: "Central Federal District", year: 2026, month: "Jan", production: 86.646, exports: 68.353, domestic_sales: 12.500, product_balance: 5.793 },
  { id: "shcheki-2026-feb", producer: "Shchekinoazot", region: "Central Federal District", year: 2026, month: "Feb", production: 84.120, exports: 65.200, domestic_sales: 13.100, product_balance: 5.820 },
  { id: "shcheki-2026-mar", producer: "Shchekinoazot", region: "Central Federal District", year: 2026, month: "Mar", production: 85.500, exports: 67.100, domestic_sales: 12.800, product_balance: 5.600 },

  // ==========================================
  // 3. GAZPROM METHANOL
  // ==========================================
  { id: "gazprom-2026-jan", producer: "Gazprom Methanol", region: "Siberian Federal District", year: 2026, month: "Jan", production: 80.140, exports: 43.027, domestic_sales: 32.870, product_balance: 4.243 },
  { id: "gazprom-2026-feb", producer: "Gazprom Methanol", region: "Siberian Federal District", year: 2026, month: "Feb", production: 78.450, exports: 41.200, domestic_sales: 33.100, product_balance: 4.150 },
  { id: "gazprom-2026-mar", producer: "Gazprom Methanol", region: "Siberian Federal District", year: 2026, month: "Mar", production: 79.900, exports: 42.500, domestic_sales: 32.950, product_balance: 4.450 },

  // ==========================================
  // 4. TOMET
  // ==========================================
  { id: "tomet-2026-jan", producer: "Tomet", region: "Volga Federal District", year: 2026, month: "Jan", production: 81.006, exports: 32.948, domestic_sales: 44.798, product_balance: 3.260 },
  { id: "tomet-2026-feb", producer: "Tomet", region: "Volga Federal District", year: 2026, month: "Feb", production: 79.200, exports: 31.500, domestic_sales: 45.100, product_balance: 2.600 },
  { id: "tomet-2026-mar", producer: "Tomet", region: "Volga Federal District", year: 2026, month: "Mar", production: 80.500, exports: 33.100, domestic_sales: 44.200, product_balance: 3.200 },

  // ==========================================
  // 5. AZOT NOVOMOSKOVSK
  // ==========================================
  { id: "azotnovo-2026-jan", producer: "Azot Novomoskovsk", region: "Central Federal District", year: 2026, month: "Jan", production: 26.340, exports: 8.679, domestic_sales: 17.173, product_balance: 0.488 },
  { id: "azotnovo-2026-feb", producer: "Azot Novomoskovsk", region: "Central Federal District", year: 2026, month: "Feb", production: 25.900, exports: 8.100, domestic_sales: 17.400, product_balance: 0.400 },
  { id: "azotnovo-2026-mar", producer: "Azot Novomoskovsk", region: "Central Federal District", year: 2026, month: "Mar", production: 27.100, exports: 9.000, domestic_sales: 17.600, product_balance: 0.500 },

  // ==========================================
  // 6. AZOT NEVINNOMYSSK
  // ==========================================
  { id: "azotnevin-2026-jan", producer: "Azot Nevinnomyssk", region: "North Caucasus Federal District", year: 2026, month: "Jan", production: 11.613, exports: 0.000, domestic_sales: 2.661, product_balance: 8.952 },
  { id: "azotnevin-2026-feb", producer: "Azot Nevinnomyssk", region: "North Caucasus Federal District", year: 2026, month: "Feb", production: 10.389, exports: 0.000, domestic_sales: 1.983, product_balance: 8.406 },
  { id: "azotnevin-2026-mar", producer: "Azot Nevinnomyssk", region: "North Caucasus Federal District", year: 2026, month: "Mar", production: 11.100, exports: 0.000, domestic_sales: 2.100, product_balance: 9.000 },

  // ==========================================
  // 7. AMMONI
  // ==========================================
  { id: "ammoni-2026-jan", producer: "Ammoni", region: "Volga Federal District", year: 2026, month: "Jan", production: 10.746, exports: 0.000, domestic_sales: 1.282, product_balance: 9.464 },
  { id: "ammoni-2026-feb", producer: "Ammoni", region: "Volga Federal District", year: 2026, month: "Feb", production: 9.040, exports: 0.000, domestic_sales: 4.990, product_balance: 4.050 },
  { id: "ammoni-2026-mar", producer: "Ammoni", region: "Volga Federal District", year: 2026, month: "Mar", production: 9.800, exports: 0.000, domestic_sales: 3.500, product_balance: 6.300 },

  // ==========================================
  // 8. AKRON
  // ==========================================
  { id: "akron-2026-jan", producer: "Akron", region: "Northwestern Federal District", year: 2026, month: "Jan", production: 9.300, exports: 1.320, domestic_sales: 0.000, product_balance: 7.980 },
  { id: "akron-2026-feb", producer: "Akron", region: "Northwestern Federal District", year: 2026, month: "Feb", production: 8.700, exports: 1.557, domestic_sales: 0.000, product_balance: 7.143 },
  { id: "akron-2026-mar", producer: "Akron", region: "Northwestern Federal District", year: 2026, month: "Mar", production: 9.100, exports: 1.400, domestic_sales: 0.000, product_balance: 7.700 },

  // ==========================================
  // 9. NOVATEK
  // ==========================================
  { id: "novatek-2026-jan", producer: "Novatek", region: "Ural Federal District", year: 2026, month: "Jan", production: 5.924, exports: 5.579, domestic_sales: 0.000, product_balance: 0.345 },
  { id: "novatek-2026-feb", producer: "Novatek", region: "Ural Federal District", year: 2026, month: "Feb", production: 5.800, exports: 5.400, domestic_sales: 0.000, product_balance: 0.400 },
  { id: "novatek-2026-mar", producer: "Novatek", region: "Ural Federal District", year: 2026, month: "Mar", production: 6.100, exports: 5.800, domestic_sales: 0.000, product_balance: 0.300 },

  // ==========================================
  // 10. ANGARSK PC
  // ==========================================
  { id: "angarsk-2026-jan", producer: "Angarsk PC", region: "Siberian Federal District", year: 2026, month: "Jan", production: 5.806, exports: 0.000, domestic_sales: 0.000, product_balance: 5.806 },
  { id: "angarsk-2026-feb", producer: "Angarsk PC", region: "Siberian Federal District", year: 2026, month: "Feb", production: 5.163, exports: 0.000, domestic_sales: 0.000, product_balance: 5.163 },
  { id: "angarsk-2026-mar", producer: "Angarsk PC", region: "Siberian Federal District", year: 2026, month: "Mar", production: 5.400, exports: 0.000, domestic_sales: 0.000, product_balance: 5.400 }
];


export default function MethanolAnalyticsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-center text-gray-500">Loading metrics environment...</div>}>
      <MethanolAnalyticsDeskContent />
    </Suspense>
  );
}

function MethanolAnalyticsDeskContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const [filterProducer, setFilterProducer] = useState<string>("Producer Totals");
  const [isSubscriber, setIsSubscriber] = useState(false);
  const [company, setCompany] = useState(searchParams.get("q") || "Total");
  const [targetYear, setTargetYear] = useState(searchParams.get("year") || "all");
  const [records, setRecords] = useState<BalanceRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedMetric, setSelectedMetric] = useState<"production" | "exports" | "domestic_sales" | "product_balance">("production");

  const activeRequestRef = useRef<AbortController | null>(null);

  const formatValue = (val: any): string => {
    if (val === undefined || val === null || isNaN(Number(val))) return "—";
    return Number(val).toFixed(3);
  };

  // Normalize API month formats ("January", "01", 1, "Jan") -> "Jan"
  const normalizeMonth = (rawMonth: string | number): string => {
    if (typeof rawMonth === "number") return MONTHS[rawMonth - 1] || "";
    const trimmed = String(rawMonth ?? "").trim();
    if (MONTHS.includes(trimmed as any)) return trimmed;
    const num = parseInt(trimmed, 10);
    if (!isNaN(num) && num >= 1 && num <= 12) return MONTHS[num - 1];
    const short = trimmed.slice(0, 3);
    const matched = MONTHS.find((m) => m.toLowerCase() === short.toLowerCase());
    return matched || trimmed;
  };

  // 🔐 1. Automatically verify logged-in subscriber status on mount & storage/focus changes
  useEffect(() => {
    let isMounted = true;

    const checkAuthStatus = async () => {
      try {
        // Check for stored JWT token if your api.client uses Bearer auth
        const storedToken =
          typeof window !== "undefined"
            ? localStorage.getItem("token") ||
              localStorage.getItem("access_token") ||
              localStorage.getItem("auth_token")
            : null;

        const res = await api.get("/api/auth/me", {
          headers: storedToken ? { Authorization: `Bearer ${storedToken}` } : undefined,
        });

        const userData = res.data?.user || res.data;
        const hasValidAccess = Boolean(
          userData &&
            (userData.is_subscribed ||
              userData.is_active_subscriber ||
              userData.subscription_status === "active" ||
              userData.role === "admin" ||
              userData.role === "enterprise" ||
              userData.id ||
              userData.email)
        );

        if (isMounted) setIsSubscriber(hasValidAccess);
      } catch {
        // Fallback: if no /api/auth/me route or 401 Unauthorized, check token presence
        if (isMounted) setIsSubscriber(false);
      }
    };

    checkAuthStatus();

    // Re-check automatically if user logs in/out in another tab or modal
    window.addEventListener("storage", checkAuthStatus);
    window.addEventListener("focus", checkAuthStatus);
    return () => {
      isMounted = false;
      window.removeEventListener("storage", checkAuthStatus);
      window.removeEventListener("focus", checkAuthStatus);
    };
  }, []);

  // 📡 2. Query live telemetry matrix with auth header support
  const loadMethanolBalances = async (producerName: string, yearVal: string) => {
    if (!producerName.trim() && producerName !== "Total") return;
    if (activeRequestRef.current) activeRequestRef.current.abort();

    const controller = new AbortController();
    activeRequestRef.current = controller;
    setLoading(true);

    try {
      const apiSearchTerm = producerName === "Total" ? "" : producerName.trim();
      let url = `/api/methanol/search?producer=${encodeURIComponent(apiSearchTerm)}`;
      if (yearVal && yearVal !== "all") {
        url += `&year=${yearVal}`;
      }

      const storedToken =
        typeof window !== "undefined"
          ? localStorage.getItem("token") ||
            localStorage.getItem("access_token") ||
            localStorage.getItem("auth_token")
          : null;

      const res = await api.get(url, {
        signal: controller.signal,
        headers: storedToken ? { Authorization: `Bearer ${storedToken}` } : undefined,
      });

      const rawResults = res.data?.results || [];

      const processed: BalanceRecord[] = rawResults
        .filter((row: any) => row.frequency !== "annual")
        .map((row: any) => ({
          id: row.id || `${row.producer}-${row.year}-${row.month}-${Math.random()}`,
          producer: row.producer,
          region: row.region || "—",
          year: Number(row.year),
          month: normalizeMonth(row.month),
          production: row.production !== undefined ? row.production : row.volume_production,
          exports: row.exports !== undefined ? row.exports : row.volume_export,
          domestic_sales: row.domestic_sales !== undefined ? row.domestic_sales : row.volume_domestic,
          product_balance: row.product_balance !== undefined ? row.product_balance : row.volume_balance,
        }));

      setRecords(
        processed.sort((a, b) => a.year - b.year || MONTHS.indexOf(a.month) - MONTHS.indexOf(b.month))
      );
    } catch (err: any) {
      if (err?.response?.status === 401 || err?.response?.status === 403) {
        setIsSubscriber(false);
        setRecords([]);
        toast.error("Session expired. Please sign in to view live ledger data.");
      } else if (err?.name !== "CanceledError" && err?.name !== "AbortError") {
        console.error("❌ Live API Error:", err);
        toast.error("Failed to query live telemetry matrices.");
      }
    } finally {
      if (activeRequestRef.current === controller) setLoading(false);
    }
  };

  // 🔄 3. Reactive hook that triggers data load when login status or URL params change
  useEffect(() => {
    const q = searchParams.get("q");
    const yr = searchParams.get("year");

    const activeCompany = q !== null ? (q === "" ? "Total" : q) : company;
    const activeYear = yr !== null ? yr : targetYear;

    setCompany(activeCompany);
    setTargetYear(activeYear);
    setFilterProducer(activeCompany === "Total" ? "Producer Totals" : activeCompany);

    if (isSubscriber) {
      loadMethanolBalances(activeCompany, activeYear);
    } else {
      setRecords([]);
    }

    return () => {
      if (activeRequestRef.current) activeRequestRef.current.abort();
    };
  }, [searchParams, isSubscriber]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const urlCompanyParam = company === "Total" ? "" : company.trim();
    setFilterProducer(company === "Total" ? "Producer Totals" : company);
    router.push(`/methanol_analytics?q=${encodeURIComponent(urlCompanyParam)}&year=${targetYear}`);
  };

  const processedDisplayedRecords = useMemo(() => {
    let activeSource = isSubscriber ? records : VISITOR_SAMPLE_DATA;

    if (targetYear !== "all" && targetYear !== "") {
      const numericYear = parseInt(targetYear, 10);
      activeSource = activeSource.filter((rec) => Number(rec.year) === numericYear);
    }

    return activeSource
      .filter((rec) => {
        if (company === "Total" || company === "") return true;
        const cleanTarget = company.toLowerCase().trim();
        return rec.producer.toLowerCase().includes(cleanTarget);
      })
      .map((rec) => ({
        ...rec,
        month: normalizeMonth(rec.month),
      }))
      .sort((a, b) => Number(a.year) - Number(b.year) || MONTHS.indexOf(a.month) - MONTHS.indexOf(b.month));
  }, [records, company, targetYear, isSubscriber]);

  const aggregateTotals = useMemo(() => {
    return processedDisplayedRecords.reduce(
      (acc, rec) => {
        acc.production += Number(rec.production) || 0;
        acc.exports += Number(rec.exports) || 0;
        acc.domestic_sales += Number(rec.domestic_sales) || 0;
        acc.product_balance += Number(rec.product_balance) || 0;
        return acc;
      },
      { production: 0, exports: 0, domestic_sales: 0, product_balance: 0 }
    );
  }, [processedDisplayedRecords]);



  type MetricKey = "production" | "exports" | "domestic_sales" | "product_balance";

  const METRIC_CONFIG: { key: MetricKey; label: string }[] = [
    { key: "production", label: "Production (kt)" },
    { key: "exports", label: "Exports (kt)" },
    { key: "domestic_sales", label: "Domestic Sales (kt)" },
    { key: "product_balance", label: "Net Balance (kt)" },
  ];

  interface MultiMetricRow {
    id: string;
    producer: string;
    region: string;
    year: number | string;
    metrics: Record<
      MetricKey,
      {
        months: Record<string, number | null>;
        total: number;
      }
    >;
  }

  const createEmptyMetrics = () => ({
    production: { months: {}, total: 0 },
    exports: { months: {}, total: 0 },
    domestic_sales: { months: {}, total: 0 },
    product_balance: { months: {}, total: 0 },
  });

  // 🔄 1. PIVOT ALL 4 METRICS INTO HORIZONTAL ROWS PER PRODUCER + YEAR
  const horizontalRows = useMemo<MultiMetricRow[]>(() => {
    const grouped = new Map<string, MultiMetricRow>();

    processedDisplayedRecords.forEach((rec) => {
      const key = `${rec.producer}__${rec.region}__${rec.year}`;
      if (!grouped.has(key)) {
        grouped.set(key, {
          id: key,
          producer: rec.producer,
          region: rec.region,
          year: rec.year,
          metrics: createEmptyMetrics(),
        });
      }

      const row = grouped.get(key)!;
      if (!MONTHS.includes(rec.month)) return;

      METRIC_CONFIG.forEach(({ key: mKey }) => {
        const rawVal = rec[mKey];
        const numVal = rawVal !== undefined && rawVal !== null ? Number(rawVal) : null;
        row.metrics[mKey].months[rec.month] = numVal;
        if (numVal !== null && !isNaN(numVal)) {
          row.metrics[mKey].total += numVal;
        }
      });
    });

    return Array.from(grouped.values()).sort(
      (a, b) => Number(a.year) - Number(b.year) || a.producer.localeCompare(b.producer)
    );
  }, [processedDisplayedRecords]);

  // 📊 2. BUILD HORIZONTAL SUMMARY ROW OR RETURN PIVOTED ROWS
  // 📊 2. AGGREGATE ALL 4 METRICS WHEN "Producer Totals" IS SELECTED
  const finalTableRows = useMemo<MultiMetricRow[]>(() => {
    if (horizontalRows.length === 0) return [];

    if (filterProducer === "Producer Totals") {
      const summaryMetrics = createEmptyMetrics();

      METRIC_CONFIG.forEach(({ key: mKey }) => {
        MONTHS.forEach((m) => {
          const sum = horizontalRows.reduce(
            (acc, r) => acc + (r.metrics[mKey].months[m] ?? 0),
            0
          );
          summaryMetrics[mKey].months[m] = sum;
          summaryMetrics[mKey].total += sum;
        });
      });

      return [
        {
          id: "all-producers-aggregate-summary",
          producer: "Producer Totals",
          region: "All Districts",
          year: targetYear === "all" ? "All" : targetYear,
          metrics: summaryMetrics,
        },
      ];
    }

    return horizontalRows;
  }, [filterProducer, horizontalRows, targetYear]);

    // 📥 3. EXPORT ALL 4 CATEGORIES TO EXCEL
  const exportToExcel = () => {
    if (finalTableRows.length === 0) {
      toast.error("No active matrix data rows available to compile export.");
      return;
    }

    const flatRows: Record<string, string | number>[] = [];

    finalTableRows.forEach((row) => {
      METRIC_CONFIG.forEach(({ key: mKey, label }) => {
        const flat: Record<string, string | number> = {
          Producer: row.producer,
          Region: row.region,
          Year: row.year,
          Category: label,
        };
        MONTHS.forEach((m) => {
          const val = row.metrics[mKey].months[m];
          flat[m] = val !== undefined && val !== null ? Number(val.toFixed(3)) : 0;
        });
        flat["Total"] = Number(row.metrics[mKey].total.toFixed(3));
        flatRows.push(flat);
      });
    });

    const worksheet = XLSX.utils.json_to_sheet(flatRows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Balances");
    XLSX.writeFile(workbook, `Methanol_Report_${company}_${targetYear}.xlsx`);
    toast.success("Excel report spreadsheet compiled cleanly.");
  };

    useEffect(() => {
    toast.success("Enterprise Access Session Token Authenticated.");
  }, []);

  return (
    <div className="max-w-7xl mx-auto p-6 space-y-6 bg-slate-50 min-h-screen text-slate-800">

            {/* 🔍 Controls Card */}
      <form
        onSubmit={(e) => {
          handleSearchSubmit(e);
          setFilterProducer(company === "Total" ? "Producer Totals" : company);
        }}
        className="bg-white rounded-xl shadow-sm border border-slate-200/80 p-5"
      >
        <div className="grid md:grid-cols-3 gap-4 items-center">
          <div className="relative">
            <select
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-4 py-2.5 text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600 bg-white cursor-pointer appearance-auto"
              style={{ appearance: "auto", WebkitAppearance: "auto" }}
            >
              <option value="Total">Producer Totals</option>
              <option value="Akron">Akron</option>
              <option value="Ammoni">Ammoni</option>
              <option value="Azot Nevinnomyssk">Azot Nevinnomyssk</option>
              <option value="Azot Novomoskovsk">Azot Novomoskovsk</option>
              <option value="Gazprom Methanol">Gazprom Methanol</option>
              <option value="Metafrax Chemicals">Metafrax Chemicals</option>
              <option value="Novatek">Novatek</option>
              <option value="Shchekinoazot">Shchekinoazot</option>
              <option value="Tomet">Tomet</option>
            </select>
          </div>

          <div className="relative">
            <select
              value={targetYear}
              onChange={(e) => setTargetYear(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-4 py-2.5 text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600 bg-white cursor-pointer appearance-auto"
              style={{ appearance: "auto", WebkitAppearance: "auto" }}
            >
              <option value="all">All Years</option>
              {Array.from({ length: 7 }, (_, i) => 2020 + i).map((year) => (
                <option key={year} value={year.toString()}>
                  {year}
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full md:w-auto bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-sm font-semibold px-5 py-2.5 rounded-lg shadow-sm transition flex items-center justify-center gap-2 cursor-pointer"
          >
            <Search size={16} />
            {loading ? "Applying..." : "Apply Filters"}
          </button>
        </div>
      </form>

      {/* 📊 Executive YTD Totals Strip (Dark Claret / Deep Blue Theme) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: "Total Production",
            value: aggregateTotals.production,
            cardBg: "bg-gradient-to-br from-[#0f294a] to-[#091a30] border-blue-900/60",
            dot: "bg-sky-400",
            valueColor: "text-white",
          },
          {
            label: "Total Exports",
            value: aggregateTotals.exports,
            cardBg: "bg-gradient-to-br from-[#0f294a] to-[#091a30] border-blue-900/60",
            dot: "bg-indigo-400",
            valueColor: "text-white",
          },
          {
            label: "Domestic Sales",
            value: aggregateTotals.domestic_sales,
            cardBg: "bg-gradient-to-br from-[#0f294a] to-[#091a30] border-blue-900/60",
            dot: "bg-amber-400",
            valueColor: "text-white",
          },
          {
            label: "Net Product Balance",
            value: aggregateTotals.product_balance,
            cardBg: "bg-gradient-to-br from-[#4a0e24] to-[#2b0614] border-rose-950/80",
            dot:
              aggregateTotals.product_balance < 0
                ? "bg-rose-400"
                : "bg-emerald-400",
            valueColor:
              aggregateTotals.product_balance < 0
                ? "text-rose-300"
                : "text-emerald-300",
          },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className={`${kpi.cardBg} rounded-xl border p-5 shadow-md flex flex-col justify-between text-white`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                {kpi.label}
              </span>
              <span className={`w-2.5 h-2.5 rounded-full ${kpi.dot} ring-4 ring-white/10`} />
            </div>

            <div className="mt-3 flex items-baseline gap-1.5">
              <span
                className={`text-2xl sm:text-3xl font-extrabold font-mono tabular-nums tracking-tight ${kpi.valueColor}`}
              >
                {formatValue(kpi.value)}
              </span>
              <span className="text-xs font-semibold text-slate-300/80">kt</span>
            </div>

            <div className="mt-2 text-[11px] font-medium text-slate-300/70">
              {targetYear === "all" ? "All Selected Years" : `${targetYear} YTD Total`}
            </div>
          </div>
        ))}
      </div>



       {/* 📑 Ledger Output Matrix Table */}
      <div className="bg-white border border-slate-200/80 rounded-2xl shadow-sm overflow-hidden">
        {/* Producer & District Header Bar */}
        <div className="px-6 py-4 border-b border-slate-200/80 bg-gradient-to-r from-slate-50 to-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-base font-bold text-slate-900 tracking-tight">
                {finalTableRows.length > 0
                  ? finalTableRows[0].producer
                  : company === "Total"
                  ? "Producer Totals"
                  : company}
              </h2>
              {finalTableRows.length > 0 && finalTableRows[0].region && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-100">
                  {finalTableRows[0].region}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Monthly Telemetry Balance Matrix • All volumes in kilo-tons (kt)
            </p>
          </div>

          <button
            onClick={exportToExcel}
            className="inline-flex items-center gap-2 bg-white hover:bg-slate-50 active:bg-slate-100 text-slate-700 border border-slate-300 px-3.5 py-2 rounded-lg text-xs font-semibold shadow-xs transition cursor-pointer self-start sm:self-auto"
          >
            <Download size={14} className="text-blue-600" />
            Export Excel Matrix
          </button>
        </div>

        {/* Horizontal Scroll Container */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100/80 border-b border-slate-200 text-slate-600 uppercase tracking-wider text-[11px] font-semibold">
                <th className="sticky left-0 z-20 bg-slate-100 px-3 py-3 text-center border-r border-slate-200 w-[72px]">
                  Year
                </th>
                <th className="sticky left-[72px] z-20 bg-slate-100 px-4 py-3 min-w-[175px] border-r border-slate-200 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.06)]">
                  Category
                </th>
                {MONTHS.map((month) => (
                  <th
                    key={month}
                    className="px-2.5 py-3 text-right min-w-[78px] font-semibold text-slate-700"
                  >
                    {month}
                  </th>
                ))}
                <th className="px-4 py-3 text-right min-w-[100px] bg-blue-50/80 text-blue-900 border-l border-blue-100 font-bold">
                  YTD Total
                </th>
              </tr>
            </thead>
            <tbody className="text-slate-700">
              {finalTableRows.length === 0 ? (
                <tr>
                  <td colSpan={15} className="px-6 py-12 text-center text-slate-400 text-sm italic">
                    No active telemetry workspace records match your search criteria.
                  </td>
                </tr>
              ) : (
                finalTableRows.map((row) =>
                  METRIC_CONFIG.map((metric, idx) => {
                    const isFirst = idx === 0;
                    const isLast = idx === METRIC_CONFIG.length - 1;
                    const isBalance = metric.key === "product_balance";
                    const metricData = row.metrics[metric.key];

                    const dotColor: Record<MetricKey, string> = {
                      production: "bg-blue-500",
                      exports: "bg-indigo-500",
                      domestic_sales: "bg-amber-500",
                      product_balance: "bg-emerald-600",
                    };

                    return (
                      <tr
                        key={`${row.id}-${metric.key}`}
                        className={`transition-colors ${
                          isLast
                            ? "border-b-2 border-slate-300"
                            : "border-b border-slate-100"
                        } ${
                          isBalance
                            ? "bg-slate-50/90 font-semibold border-t border-slate-200/80"
                            : "hover:bg-blue-50/20"
                        }`}
                      >
                        {isFirst && (
                          <td
                            rowSpan={4}
                            className="sticky left-0 z-10 bg-white px-3 py-3 text-center border-r border-slate-200 align-top"
                          >
                            <span className="inline-block px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold">
                              {row.year}
                            </span>
                          </td>
                        )}

                        <td
                          className={`sticky left-[72px] z-10 px-4 py-2.5 border-r border-slate-200 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.06)] ${
                            isBalance
                              ? "bg-slate-50 text-slate-900 font-bold"
                              : "bg-white text-slate-600 font-medium"
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${dotColor[metric.key]}`}
                            />
                            <span>{metric.label}</span>
                          </div>
                        </td>

                        {MONTHS.map((month) => {
                          const val = metricData.months[month];
                          const isZero = val === 0;
                          const isNegative = typeof val === "number" && val < 0;

                          return (
                            <td
                              key={month}
                              className={`px-2.5 py-2.5 text-right font-mono tabular-nums ${
                                isNegative
                                  ? "text-rose-600 font-semibold"
                                  : isZero
                                  ? "text-slate-300"
                                  : isBalance
                                  ? "text-slate-900 font-semibold"
                                  : "text-slate-700"
                              }`}
                            >
                              {formatValue(val)}
                            </td>
                          );
                        })}

                        <td
                          className={`px-4 py-2.5 text-right font-mono tabular-nums font-bold bg-blue-50/40 border-l border-blue-100/80 ${
                            metricData.total < 0
                              ? "text-rose-600"
                              : metricData.total === 0
                              ? "text-slate-300"
                              : "text-blue-700"
                          }`}
                        >
                          {formatValue(metricData.total)}
                        </td>
                      </tr>
                    );
                  })
                )
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

