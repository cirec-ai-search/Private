"use client";

import { useState, useMemo } from "react";
import ArticleCard from "./ArticleCard";

const PRODUCTS = ["Ethylene", "Methanol", "Polypropylene", "Polyethylene"];
const PRODUCERS = ["SIBUR", "Nizhnekamskneftekhim", "Kazanorgsintez"];

export default function SearchWorkspace({
  articles,
  onSynthesize,
  aiSummary,
  isGenerating,
}: {
  articles: any[];
  onSynthesize: (selectedArticles: any[]) => void;
  aiSummary?: string;
  isGenerating?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [searchInDesc, setSearchInDesc] = useState(true);
  const [selectedProducts, setSelectedProducts] = useState<string[]>([]);
  const [selectedProducers, setSelectedProducers] = useState<string[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const toggleTag = (tag: string, list: string[], setList: (v: string[]) => void) => {
    setList(list.includes(tag) ? list.filter((t) => t !== tag) : [...list, tag]);
  };

  const toggleArticle = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : prev.length < 8 ? [...prev, id] : prev
    );
  };

  // Multi-tag filtering (OR within group, AND across groups)
  const filteredArticles = useMemo(() => {
    const q = query.trim().toLowerCase();
    return articles.filter((article) => {
      const tags: string[] = article.tags || [];
      if (selectedProducts.length > 0 && !selectedProducts.some((t) => tags.includes(t))) {
        return false;
      }
      if (selectedProducers.length > 0 && !selectedProducers.some((t) => tags.includes(t))) {
        return false;
      }
      if (q) {
        const inTitle = article.title?.toLowerCase().includes(q);
        const inSummary = searchInDesc && article.summary?.toLowerCase().includes(q);
        if (!inTitle && !inSummary) return false;
      }
      return true;
    });
  }, [articles, query, searchInDesc, selectedProducts, selectedProducers]);

  // Determine exact articles sent to AI (checked items, or top 5 filtered results)
  const articlesForAi = useMemo(() => {
    if (selectedIds.length > 0) {
      return filteredArticles.filter((a) => selectedIds.includes(a.id || a.slug));
    }
    return filteredArticles.slice(0, 5);
  }, [filteredArticles, selectedIds]);

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Top Search & Tag Filter Bar */}
      <header className="sticky top-0 z-10 bg-white border-b border-gray-200 px-6 py-4">
        <div className="max-w-7xl mx-auto space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search petrochemical reports, capacities, shutdowns..."
              className="flex-1 min-w-[260px] rounded-lg border border-gray-300 px-3.5 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
            <label className="flex items-center gap-1.5 text-sm text-gray-600 cursor-pointer">
              <input
                type="checkbox"
                checked={searchInDesc}
                onChange={(e) => setSearchInDesc(e.target.checked)}
                className="rounded border-gray-300 text-blue-600"
              />
              Search in description
            </label>
            <button
              onClick={() => onSynthesize(articlesForAi)}
              disabled={isGenerating || articlesForAi.length === 0}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
            >
              {isGenerating
                ? "Synthesizing..."
                : `Synthesize AI (${
                    selectedIds.length > 0
                      ? `${articlesForAi.length} selected`
                      : `Top ${articlesForAi.length}`
                  })`}
            </button>
          </div>

          {/* Clickable Product & Producer Pills */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-gray-400 font-medium">Products:</span>
            {PRODUCTS.map((tag) => {
              const active = selectedProducts.includes(tag);
              return (
                <button
                  key={tag}
                  onClick={() => toggleTag(tag, selectedProducts, setSelectedProducts)}
                  className={`px-3 py-1 rounded-full border transition-colors cursor-pointer ${
                    active
                      ? "bg-blue-600 text-white border-blue-600"
                      : "bg-gray-100 text-gray-700 border-gray-200 hover:bg-gray-200"
                  }`}
                >
                  {tag}
                </button>
              );
            })}

            <span className="text-gray-400 font-medium ml-2">Producers:</span>
            {PRODUCERS.map((tag) => {
              const active = selectedProducers.includes(tag);
              return (
                <button
                  key={tag}
                  onClick={() => toggleTag(tag, selectedProducers, setSelectedProducers)}
                  className={`px-3 py-1 rounded-full border transition-colors cursor-pointer ${
                    active
                      ? "bg-blue-600 text-white border-blue-600"
                      : "bg-gray-100 text-gray-700 border-gray-200 hover:bg-gray-200"
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Main Two-Column Workspace */}
      <main className="max-w-7xl mx-auto px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column (8/12 ≈ 66%): Archive Feed */}
        <section className="lg:col-span-8 space-y-3">
          <div className="flex justify-between text-xs text-gray-500 px-1">
            <span>Showing {filteredArticles.length} reports</span>
            <span>Check up to 8 reports for a custom AI brief</span>
          </div>

          {filteredArticles.map((article) => {
            const id = article.id || article.slug;
            return (
              <ArticleCard
                key={id}
                article={article}
                isSelected={selectedIds.includes(id)}
                onToggleSelect={toggleArticle}
              />
            );
          })}
        </section>

        {/* Right Column (4/12 ≈ 33%): Sticky AI Synthesis Brief */}
        <aside className="lg:col-span-4 sticky top-28 bg-white border border-gray-200 rounded-lg p-5 shadow-sm">
          <div className="flex items-center justify-between border-b border-gray-100 pb-3 mb-3">
            <h2 className="font-semibold text-gray-900 text-sm">AI Intelligence Brief</h2>
            <span className="text-[11px] font-medium bg-blue-50 text-blue-700 px-2.5 py-0.5 rounded">
              {selectedIds.length > 0
                ? `${articlesForAi.length} Selected`
                : `Top ${articlesForAi.length} Reports`}
            </span>
          </div>

          <div className="text-sm text-gray-700 leading-relaxed whitespace-pre-line">
            {aiSummary ||
              "Filter the archive or check specific reports on the left, then click 'Synthesize AI' to generate a brief."}
          </div>
        </aside>
      </main>
    </div>
  );
}
