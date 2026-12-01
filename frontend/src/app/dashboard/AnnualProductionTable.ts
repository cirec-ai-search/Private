"use client";

import React, { useState, useEffect } from "react";
import { searchApi } from "@/api.client";

const MONTHS_KEYS = ["Jan", "Feb", "Mar", "Apr", "May", "June", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export default function CombinedAnnualTable({ producer, targetYear }: { producer: string; targetYear: number }) {
  const [dataRows, setDataRows] = useState<{ production: any; export: any } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!producer) return;
    setLoading(true);

    searchApi.searchArticles(`q=${encodeURIComponent(producer)}&limit=50`)
      .then((res) => {
        const results = res.data.results || [];
        
        // Filter rows by manufacturer name keywords
        const cleanProdName = producer.toLowerCase().split(" ")[0];
        const matchRecords = results.filter(
          (r: any) => r.year === targetYear && r.producer.toLowerCase().includes(cleanProdName)
        );

        const prodMetrics: { [key: string]: number } = {};
        const exportMetrics: { [key: string]: number } = {};
        MONTHS_KEYS.forEach(m => { prodMetrics[m] = 0; exportMetrics[m] = 0; });

        let regionName = "Central Federal District";
        let finalProdName = producer;

        matchRecords.forEach((entry: any) => {
          regionName = entry.region;
          finalProdName = entry.producer;
          const type = entry.data_type || "production";
          
          const cleanMonthKey = MONTHS_KEYS.find(m => entry.month.toLowerCase().startsWith(m.toLowerCase().slice(0, 3)));
          if (cleanMonthKey) {
            if (type === "production") prodMetrics[cleanMonthKey] = entry.volume_kilotons;
            if (type === "export") exportMetrics[cleanMonthKey] = entry.volume_kilotons;
          }
        });

        setDataRows({
          production: { name: finalProdName, region: regionName, year: targetYear, months: prodMetrics, total: Object.values(prodMetrics).reduce((a, b) => a + b, 0) },
          export: { name: finalProdName, region: regionName, year: targetYear, months: exportMetrics, total: Object.values(exportMetrics).reduce((a, b) => a + b, 0) }
        });
      })
      .catch(err => console.error(err))
      .finally(() => setLoading(false));
  }, [producer, targetYear]);

  if (loading) return <div className="h-32 bg-gray-50 rounded border animate-pulse my-4" />;
  if (!dataRows) return <p className="text-sm text-gray-400">No records loaded.</p>;

  return (
    <div className="w-full overflow-x-auto my-6 border border-gray-200 rounded-xl shadow-sm bg-white">
      <table className="w-full text-left border-collapse min-w-[900px]">
        <thead>
          <tr className="bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-600 uppercase tracking-wider">
            <th className="py-3 px-4">Producer Metrics</th>
            <th className="py-3 px-4">Metric Category</th>
            {MONTHS_KEYS.map(m => <th key={m} className="py-3 px-2 text-center">{m}</th>)}
            <th className="py-3 px-4 text-right">YTD Total</th>
          </tr>
        </thead>
        <tbody className="text-sm divide-y divide-gray-100">
          {/* PRODUCTION DATA ROW VIEW LAYER */}
          <tr className="hover:bg-gray-50/50">
            <td className="py-3.5 px-4 font-bold text-gray-900 rowspan-2">{dataRows.production.name}</td>
            <td className="py-3.5 px-4"><span className="bg-green-50 text-green-700 text-xs font-medium px-2 py-0.5 rounded">🏭 Production</span></td>
            {MONTHS_KEYS.map(m => <td key={m} className="py-3.5 px-2 text-center font-mono text-xs">{dataRows.production.months[m] > 0 ? dataRows.production.months[m].toFixed(1) : "-"}</td>)}
            <td className="py-3.5 px-4 text-right font-bold text-green-600 font-mono">{dataRows.production.total.toFixed(1)} kt</td>
          </tr>
          {/* EXPORT DATA ROW VIEW LAYER */}
          <tr className="hover:bg-gray-50/50 bg-slate-50/30">
            <td className="py-3.5 px-4 font-bold text-gray-900 invisible">{dataRows.export.name}</td>
            <td className="py-3.5 px-4"><span className="bg-blue-50 text-brand-700 text-xs font-medium px-2 py-0.5 rounded">🚢 Export</span></td>
            {MONTHS_KEYS.map(m => <td key={m} className="py-3.5 px-2 text-center font-mono text-xs">{dataRows.export.months[m] > 0 ? dataRows.export.months[m].toFixed(1) : "-"}</td>)}
            <td className="py-3.5 px-4 text-right font-bold text-brand-600 font-mono">{dataRows.export.total.toFixed(1)} kt</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
