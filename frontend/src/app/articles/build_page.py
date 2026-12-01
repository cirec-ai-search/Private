import os

target = "page.tsx"

# Part 1: Imports and Types
part1 = """'use client';
import { useState, useEffect, useRef } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Search, FileText, Calendar, RefreshCw, BookOpen, ExternalLink } from 'lucide-react';
import toast from 'react-hot-toast';

interface ArticleResult {
  id?: string; articleId?: string; title?: string; content?: string;
  text?: string; document?: string; filename?: string; issue_no?: string;
  issueNo?: string; posted_date_raw?: string; postedDateRaw?: string;
  month?: string; year?: number | string; url?: string;
  confidence_score?: number | string; score?: number | string;
  published_date?: string; date?: string; excerpt?: string;
}
"""

# Part 2: Component State and Hook Operations (Bypassing proxy interception loops)
part2 = """
export default function ArticlesSearchPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [query, setQuery] = useState(searchParams.get('q') || 'SIBUR');
  const [selectedYear, setSelectedYear] = useState(searchParams.get('year') || 'all');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [activeArticle, setActiveArticle] = useState(null);
  const activeRequestRef = useRef(null);

  const fetchArticles = async (q, yearVal) => {
    if (!q.trim()) return;
    if (activeRequestRef.current) activeRequestRef.current.abort();
    const controller = new AbortController();
    activeRequestRef.current = controller;
    setLoading(true); setSearched(true);
    try {
      let queryParam = 'q=' + encodeURIComponent(q.trim());
      if (yearVal && yearVal !== 'all') queryParam += '&year=' + yearVal;
      
      // 🟢 SAFE WINDOW LOCATION OVERRIDE: Forces browser network engines straight to Port 8001
      const backendUrl = window.location.protocol + '//' + window.location.hostname + ':8001/api/articles/search?' + queryParam;
      console.log('📡 Sending un-proxied pipeline target query to:', backendUrl);
      
      const response = await fetch(backendUrl);
      const res = await response.json();
      
      const extractedResults = res?.results || res || [];
      setResults(extractedResults);
      if (extractedResults.length > 0) setActiveArticle(extractedResults[0]);
      else setActiveArticle(null);
    } catch (err) {
      if (err.name === 'CanceledError' || err.name === 'AbortError') return;
      toast.error('Backend database connection error.');
    } finally {
      if (activeRequestRef.current === controller) setLoading(false);
    }
  };

  useEffect(() => {
    const q = searchParams.get('q') || 'SIBUR';
    const yr = searchParams.get('year') || 'all';
    setQuery(q); setSelectedYear(yr); fetchArticles(q, yr);
    return () => { if (activeRequestRef.current) activeRequestRef.current.abort(); };
  }, [searchParams]);
"""

# Part 3: Handlers and Search View Form Elements
part3 = """
  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (query.trim()) router.push('/articles?q=' + encodeURIComponent(query.trim()) + '&year=' + selectedYear);
  };

  const handleQuickFilter = (tag) => {
    setQuery(tag);
    router.push('/articles?q=' + encodeURIComponent(tag) + '&year=' + selectedYear);
  };

  return (
    <div className="max-w-7xl mx-auto py-10 px-6 bg-slate-50 min-h-screen text-slate-800">
      <div className="flex items-center gap-3 mb-8">
        <FileText className="text-emerald-500" size={28} />
        <h1 className="text-2xl font-black text-slate-900 tracking-tight">Russian Intelligence Market Desk</h1>
      </div>
      <div className="mb-10">
        <form onSubmit={handleSearchSubmit} className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm flex flex-wrap items-center gap-4 max-w-4xl">
          <div className="flex items-center gap-2 flex-1 min-w-[280px]">
            <Search className="text-slate-400 shrink-0" size={18} />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search..." className="w-full border-none bg-transparent text-sm text-slate-900 outline-none focus:ring-0" />
          </div>
          <button type="submit" className="bg-emerald-500 hover:bg-emerald-600 text-white text-sm px-6 py-2 rounded-lg font-bold border-none cursor-pointer">Query Archive</button>
        </form>
        <div className="flex items-center gap-2 mt-4 pl-1">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Quick Filters:</span>
          {["SIBUR", "MOL", "Metafrax", "Polyethylene"].map((tag) => (
            <button key={tag} onClick={() => handleQuickFilter(tag)} className="bg-white hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-slate-600 hover:text-emerald-700 text-xs px-3 py-1 rounded-full font-medium transition-all shadow-sm cursor-pointer border-solid">{tag}</button>
          ))}
        </div>
      </div>
"""

# Part 4: Layout Grid Columns Mapping & Details Card Reader Panel
part4 = """
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 flex flex-col gap-4">
          {loading && <div className="py-20 text-center"><RefreshCw className="animate-spin text-emerald-500 mx-auto" size={28} /></div>}
          
          {!loading && searched && (!results || results.length === 0) && (
            <div className="p-10 bg-white border border-solid border-slate-200 rounded-xl text-center">
              No intelligence records found matching "{query}" inside the collection vector ledger maps.
            </div>
          )}
          
          {!loading && results && Array.isArray(results) && results.map((item, idx) => {
            const documentContent = item?.excerpt || item?.text || item?.content || item?.document || "";
            const displayTitle = item?.title || "Untitled Archive Document";
            const issueNoClean = item?.issueNo || item?.issue_no || "N/A";
            const displayDate = item?.postedDateRaw || item?.posted_date_raw || "Historic Archive";
            const isSelected = activeArticle ? (activeArticle.id === item.id || activeArticle.articleId === item.articleId) : false;

            return (
              <div 
                key={item?.id || item?.articleId || idx} 
                onClick={() => setActiveArticle(item)} 
                className={`p-5 rounded-xl border border-solid cursor-pointer bg-white text-left transition-all ${
                  isSelected ? 'border-emerald-500 ring-2 ring-emerald-500/10 shadow-md' : 'border-slate-200 hover:border-slate-300 shadow-sm'
                }`}
              >
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md font-bold">Issue {issueNoClean}</span>
                  <span className="text-xs text-slate-400 font-medium">Published: {displayDate}</span>
                </div>
                <h3 className="font-bold text-base text-slate-900 mb-2 leading-snug hover:text-emerald-600 transition-colors">{displayTitle}</h3>
                <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">{documentContent}</p>
              </div>
            );
          })}
        </div>
        
        <div className="lg:col-span-5 sticky top-6">
          {activeArticle ? (
            <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm border-solid text-left">
              <div className="flex justify-between items-start gap-4 mb-4 border-b border-solid border-slate-100 pb-4">
                <div>
                  <div className="text-xs font-bold text-emerald-600 mb-1">
                    {activeArticle?.month || "Archive"} {activeArticle?.year || ""} Intelligence Feed
                  </div>
                  <h2 className="font-black text-xl text-slate-900 tracking-tight leading-tight">
                    {activeArticle?.title || "Selected Record content"}
                  </h2>
                </div>
              </div>
              <div className="flex flex-col gap-3 text-xs bg-slate-50 border border-solid border-slate-100 p-3 rounded-lg text-slate-500 mb-4 font-mono">
                <div className="flex justify-between"><span>File ID pointer:</span><span className="text-slate-700 font-bold">{activeArticle?.filename || "Raw Vector String"}</span></div>
                <div className="flex justify-between"><span>Archival Volume:</span><span className="text-slate-700 font-bold">CIREC #{activeArticle?.issueNo || activeArticle?.issue_no || "N/A"}</span></div>
              </div>
              <div className="text-sm text-slate-700 leading-relaxed font-normal whitespace-pre-wrap max-h-[480px] overflow-y-auto pr-2 bg-slate-50/50 p-4 rounded-xl border border-solid border-slate-100">
                {activeArticle?.text || activeArticle?.content || activeArticle?.document || activeArticle?.excerpt || ""}
              </div>
            </div>
          ) : (
            <div className="bg-white border border-dashed border-slate-200 rounded-xl p-12 text-center text-slate-400 text-sm font-medium shadow-inner h-64 flex flex-col justify-center items-center gap-2">
              <BookOpen size={32} className="mx-auto mb-2 text-slate-300" />
              <span>Select an entry card from the dashboard ledger list to display complete full text content diagnostics summaries.</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
"""

with open(target, "w", encoding="utf-8") as f:
    f.write(part1 + part2 + part3 + part4)

print("✨ COMPLETE page.tsx GENERATED FLAWLESSLY ON DISK FROM PIPELINE PIECES!")




