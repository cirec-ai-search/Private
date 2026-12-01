'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import {
  Search,
  FileText,
  Calendar,
  RefreshCw,
  BookOpen,
  ExternalLink,
  Sparkles,
  Layers,
  Cpu,
  Lock,
  Unlock,
  CheckSquare,
  Square,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

type SearchMode = 'hybrid' | 'ai';

interface ArticleResult {
  id?: string;
  article_id?: string;
  articleId?: string;
  title?: string;
  content?: string;
  text?: string;
  excerpt?: string;
  document?: string;
  filename?: string;
  issue_no?: string;
  issueNo?: string;
  posted_date_raw?: string;
  postedDateRaw?: string;
  month?: string;
  year?: number | string;
  url?: string;
  score?: number | string;
  is_locked?: boolean;
}

const PRODUCT_TAGS = [
  'Ethylene',
  'Propylene',
  'Benzene',
  'Paraxylene',
  'Methanol',
  'Synthetic Rubber',
  'TDI',
  'MDI',
  'Polyols',
  'Polyethylene',
  'Polypropylene',
];

const PRODUCER_TAGS = [
  'Nizhnekamskneftekhim',
  'SIBUR',
  'Orlen',
  'MOL',
];

function decodeHtmlEntities(str: string): string {
  if (!str) return '';
  return str
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&rsquo;/g, "'")
    .replace(/&lsquo;/g, "'")
    .replace(/&rdquo;/g, '"')
    .replace(/&ldquo;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&ndash;/g, '–')
    .replace(/&mdash;/g, '—')
    .replace(/&quot;/g, '"')
    .replace(/[^\S\r\n]{2,}/g, ' ')
    .trim();
}

function cleanSnippet(raw: string): string {
  return decodeHtmlEntities(raw)
    .replace(/[-+|]{3,}/g, ' ')
    .replace(/\|/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}


function normalizeCirecTables(rawText: string): string {
  if (!rawText) return '';
  const decoded = decodeHtmlEntities(rawText).replace(/<br\s*\/?>/gi, ' · ');
  const lines = decoded.split(/\r?\n/);
  const output: string[] = [];

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];

    if (/^[-+\s]{5,}$/.test(line.trim()) && line.includes('+') && line.includes('-')) {
      let bannerTitle = '';
      if (output.length > 0 && output[output.length - 1].includes('|')) {
        const prevParts = output
          .pop()!
          .split('|')
          .map((s) => s.trim())
          .filter(Boolean);
        if (prevParts.length === 1) {
          bannerTitle = prevParts.at(0) || '';
        }
      }

      if (bannerTitle) {
        output.push(`\n### ${bannerTitle}\n`);
      }

      const tableRows: string[][] = [];
      i++;
      while (i < lines.length && lines[i].includes('|') && lines[i].trim() !== '') {
        const cells = lines[i].split('|').map((c) => c.trim());
        tableRows.push(cells);
        i++;
      }

      if (tableRows.length > 0) {
        const colCount = Math.max(...tableRows.map((r) => r.length));
        const padRow = (r: string[]) =>
          Array.from({ length: colCount }, (_, idx) => r[idx] || '').join(' | ');

        output.push(`| ${padRow(tableRows.at(0)!)} |`);
        output.push(`| ${Array(colCount).fill('---').join(' | ')} |`);
        for (let rIdx = 1; rIdx < tableRows.length; rIdx++) {
          output.push(`| ${padRow(tableRows[rIdx])} |`);
        }
        output.push('');
      }
      continue;
    }

    output.push(line);
    i++;
  }

  return output.join('\n');
}

function linkifySources(markdownText: string): string {
  if (!markdownText) return '';
  return markdownText.replace(
    /(?:[\(\[]\s*Source\s*(\d+)\s*[\)\]]|\bSource\s*[\(\[]?(\d+)[\)\]]?)/gi,
    (_, g1, g2) => {
      const num = g1 || g2;
      return `[Source ${num}](#source-${num})`;
    }
  );
}




export default function ArticlesSearchPage() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const isEmbed = searchParams.get('embed') === '1';
  const subId = searchParams.get('sub_id') || '';
  const exp = searchParams.get('exp') || '';
  const sig = searchParams.get('sig') || '';

  const [query, setQuery] = useState(searchParams.get('q') || 'Russian methanol production');
  const [selectedYear, setSelectedYear] = useState(searchParams.get('year') || 'all');
  const [searchMode, setSearchMode] = useState<SearchMode>(
    (searchParams.get('mode') as SearchMode) || 'hybrid'
  );
  const [searchInDescription, setSearchInDescription] = useState(true);

  // Multi-tag state (combines with search query without overwriting it)
  const [selectedProducts, setSelectedProducts] = useState<string[]>([]);
  const [selectedProducers, setSelectedProducers] = useState<string[]>([]);

  // Selective AI state (prevents 429 token-limit errors)
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [rightTab, setRightTab] = useState<'ai' | 'reader'>('ai');

  const [results, setResults] = useState<ArticleResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [activeArticle, setActiveArticle] = useState<ArticleResult | null>(null);
  const activeRequestRef = useRef<AbortController | null>(null);

  const fetchArticles = async (
    q: string,
    yearVal: string,
    modeVal: SearchMode,
    articleIdsToSynthesize: string[] = []
  ) => {
    if (!q.trim()) return;
    if (activeRequestRef.current) activeRequestRef.current.abort();
    const controller = new AbortController();
    activeRequestRef.current = controller;
    setLoading(true);
    setSearched(true);

    try {
      const params = new URLSearchParams();
      params.set('q', q.trim());
      params.set('mode', modeVal);
      // Cap AI synthesis payload to max 5 articles to prevent 429 RateLimitError
      params.set('ai_limit', '5');
      if (articleIdsToSynthesize.length > 0) {
        params.set('article_ids', articleIdsToSynthesize.slice(0, 5).join(','));
      }
      if (yearVal && yearVal !== 'all') params.set('year', yearVal);
      if (subId && exp && sig) {
        params.set('sub_id', subId);
        params.set('exp', exp);
        params.set('sig', sig);
      }

      const headers: Record<string, string> = {};
      if (typeof window !== 'undefined') {
        const localToken =
          localStorage.getItem('token') ||
          localStorage.getItem('access_token') ||
          localStorage.getItem('auth_token');
        if (localToken) {
          headers['Authorization'] = `Bearer ${localToken}`;
        }
      }

      const backendUrl = `${window.location.protocol}//${window.location.hostname}:8000/api/articles/search?${params.toString()}`;
      const response = await fetch(backendUrl, {
        signal: controller.signal,
        headers,
      });

      if (!response.ok) {
        throw new Error(`Search API returned ${response.status}`);
      }

      const res = await response.json();
      const extractedResults: ArticleResult[] = res?.results || res || [];
      setResults(extractedResults);

      // Never set ai_synthesis_0 as the active reader article (fixes duplicate AI card!)
      const firstRealArticle = extractedResults.find((r) => r.id !== 'ai_synthesis_0') || null;
      setActiveArticle(firstRealArticle);
    } catch (err: any) {
      if (err.name === 'CanceledError' || err.name === 'AbortError') return;
      toast.error('Unable to reach intelligence search service.');
    } finally {
      if (activeRequestRef.current === controller) setLoading(false);
    }
  };

  useEffect(() => {
    const q = searchParams.get('q') || 'Russian methanol production';
    const yr = searchParams.get('year') || 'all';
    const md = (searchParams.get('mode') as SearchMode) || 'hybrid';
    setQuery(q);
    setSelectedYear(yr);
    setSearchMode(md);
    fetchArticles(q, yr, md);
    return () => {
      if (activeRequestRef.current) activeRequestRef.current.abort();
    };
  }, [searchParams]);

  const navigateSearch = (qVal: string, yrVal: string, modeVal: SearchMode) => {
    if (!qVal.trim()) return;
    const nextParams = new URLSearchParams();
    nextParams.set('q', qVal.trim());
    nextParams.set('year', yrVal);
    nextParams.set('mode', modeVal);
    if (isEmbed) nextParams.set('embed', '1');
    if (subId && exp && sig) {
      nextParams.set('sub_id', subId);
      nextParams.set('exp', exp);
      nextParams.set('sig', sig);
    }
    router.push(`/articles?${nextParams.toString()}`);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setCheckedIds([]);
    navigateSearch(query, selectedYear, searchMode);
  };

  const handleModeSwitch = (newMode: SearchMode) => {
    setSearchMode(newMode);
    if (newMode === 'ai') setRightTab('ai');
    if (query.trim()) {
      navigateSearch(query, selectedYear, newMode);
    }
  };

  const toggleProductTag = (tag: string) => {
    setSelectedProducts((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const toggleProducerTag = (tag: string) => {
    setSelectedProducers((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const toggleArticleCheck = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setCheckedIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= 5) {
        toast.error('Select up to 5 reports for AI synthesis to avoid token limits.');
        return prev;
      }
      return [...prev, id];
    });
  };

  const yearsList = [
    'all',
    '2026',
    '2025',
    '2024',
    '2023',
    '2022',
    '2021',
    '2020',
    '2019',
    '2018',
    '2015',
    '2012',
    '2010',
    '2008',
  ];

  const isSubscriberSession = results.some(
    (r) => r.id !== 'ai_synthesis_0' && r.is_locked === false
  );

  // Separate the single AI brief from the source reports
  const aiBriefItem = results.find((r) => r.id === 'ai_synthesis_0');
  const rawSourceArticles = results.filter((r) => r.id !== 'ai_synthesis_0');

  // Multi-tag & scope filter (OR within Products, OR within Producers, AND across groups)
  const filteredArticles = useMemo(() => {
    return rawSourceArticles.filter((article) => {
      const titleText = (article.title || '').toLowerCase();
      const bodyText = (
        article.content ||
        article.text ||
        article.excerpt ||
        article.document ||
        ''
      ).toLowerCase();
      const searchable = searchInDescription ? `${titleText} ${bodyText}` : titleText;

            if (selectedProducts.length > 0) {
        const matchesProduct = selectedProducts.some((tag) =>
          searchable.includes(tag.toLowerCase())
        );
        if (!matchesProduct) return false;
      }

      if (selectedProducers.length > 0) {
        const matchesProducer = selectedProducers.some((tag) =>
          searchable.includes(tag.toLowerCase())
        );
        if (!matchesProducer) return false;
      }

      return true;
    });
  }, [rawSourceArticles, selectedProducts, selectedProducers, searchInDescription]);

  const has429Error =
    aiBriefItem?.content?.includes('429') ||
    aiBriefItem?.text?.includes('RateLimitError') ||
    aiBriefItem?.excerpt?.includes('429');

  return (
    <div className="max-w-7xl mx-auto px-6 bg-slate-50 min-h-screen text-slate-800 pt-6 pb-10">
      {/* 1. Header + Search Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
        <div className="flex items-center gap-3">
          <FileText className="text-emerald-600" size={26} />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-black text-slate-900">
                CIREC Intelligence Archive
              </h1>
              {isSubscriberSession ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                  <Unlock size={11} /> Full Access
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                  <Lock size={11} /> Preview Mode
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Combined archival keyword search &amp; AI market synthesis
            </p>
          </div>
        </div>

        {/* Mode Switcher */}
         {/* Simplified 2-Mode Switcher */}
        <div className="inline-flex rounded-lg bg-white p-1 border border-slate-200 shadow-sm">
          <button
            type="button"
            onClick={() => handleModeSwitch('hybrid')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              searchMode !== 'ai'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Layers size={13} />
            Archive Search
          </button>

          <button
            type="button"
            onClick={() => handleModeSwitch('ai')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              searchMode === 'ai'
                ? 'bg-emerald-600 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Sparkles size={13} />
            AI Synthesis
          </button>
        </div>
      </div>

      {/* 2. Unified Search Bar + Multi-Tag Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm mb-6 space-y-3">
        <form onSubmit={handleSearchSubmit} className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[260px]">
            <Search
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search petrochemical reports, capacities, shutdowns..."
              className="w-full pl-10 pr-4 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
            />
          </div>

          <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={searchInDescription}
              onChange={(e) => setSearchInDescription(e.target.checked)}
              className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            Search in description
          </label>

          <div className="flex items-center gap-1.5">
            <Calendar size={15} className="text-slate-400" />
            <select
              value={selectedYear}
              onChange={(e) => {
                setSelectedYear(e.target.value);
                navigateSearch(query, e.target.value, searchMode);
              }}
              className="text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-700 focus:outline-none focus:border-emerald-600"
            >
              {yearsList.map((yr) => (
                <option key={yr} value={yr}>
                  {yr === 'all' ? 'All Years (2008–2026)' : yr}
                </option>
              ))}
            </select>
          </div>


          <button
            type="submit"
            disabled={loading}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Search
          </button>

          <button
            type="button"
            onClick={() => {
              setRightTab('ai');
              fetchArticles(query, selectedYear, 'ai', checkedIds);
            }}
            disabled={loading || filteredArticles.length === 0}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            <Sparkles size={14} />
            Synthesize AI ({checkedIds.length > 0 ? `${checkedIds.length} selected` : 'Top 5'})
          </button>
        </form>

        {/* Grouped Multi-Select Tag Pills */}
        <div className="pt-2 border-t border-slate-100 space-y-2">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-slate-400 font-semibold mr-1">Products (OR):</span>
            {PRODUCT_TAGS.map((tag) => {
              const active = selectedProducts.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleProductTag(tag)}
                  className={`px-2.5 py-1 rounded-full border transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-600 text-white border-emerald-600 font-medium'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-slate-400 font-semibold mr-1">Producers (AND):</span>
            {PRODUCER_TAGS.map((tag) => {
              const active = selectedProducers.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleProducerTag(tag)}
                  className={`px-2.5 py-1 rounded-full border transition-colors cursor-pointer ${
                    active
                      ? 'bg-slate-800 text-white border-slate-800 font-medium'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {tag}
                </button>
              );
            })}

            {(selectedProducts.length > 0 || selectedProducers.length > 0) && (
              <button
                type="button"
                onClick={() => {
                  setSelectedProducts([]);
                  setSelectedProducers([]);
                }}
                className="ml-2 inline-flex items-center gap-1 text-xs text-rose-600 hover:underline cursor-pointer"
              >
                <X size={12} /> Clear tag filters
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 3. Two-Column Split Workspace */}
            {/* 3. Three-Column Split Workspace: Archive Feed (Left) | AI Brief (Center) | Issue Reader (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        
        {/* COLUMN 1 (3/12): Compact Archive Feed */}
        <div className="lg:col-span-3 space-y-2.5">
          <div className="flex flex-col gap-0.5 text-xs text-slate-500 px-1">
            <span>
              Showing <strong>{filteredArticles.length}</strong> of {rawSourceArticles.length} issues
            </span>
            <span className="text-[11px] text-slate-400">
              Check up to 5 for custom AI brief
            </span>
          </div>

          {filteredArticles.length === 0 && searched && !loading ? (
            <div className="bg-white border border-slate-200 rounded-xl p-6 text-center text-xs text-slate-500">
              No archive issues match your current filters.
            </div>
          ) : (
            filteredArticles.map((art, idx) => {
              const artId = String(art.id || art.article_id || art.articleId || idx);
              const isChecked = checkedIds.includes(artId);
              const isViewing =
                activeArticle &&
                String(
                  activeArticle.id || activeArticle.article_id || activeArticle.articleId
                ) === artId;
              const issue = art.issue_no || art.issueNo;
              const dateStr = art.posted_date_raw || art.postedDateRaw || art.year;
              const snippet = cleanSnippet(
                art.excerpt || art.text || art.content || art.document || ''
              );

              return (
                <div
                  key={artId}
                  onClick={() => setActiveArticle(art)}
                  className={`bg-white border rounded-xl p-3 transition-all cursor-pointer flex items-start gap-2.5 ${
                    isViewing
                      ? 'border-emerald-600 ring-1 ring-emerald-600 shadow-sm'
                      : isChecked
                      ? 'border-emerald-400 bg-emerald-50/30'
                      : 'border-slate-200 hover:border-slate-300 hover:shadow-sm'
                  }`}
                >
                  <button
                    type="button"
                    onClick={(e) => toggleArticleCheck(artId, e)}
                    title="Select for AI brief"
                    className="mt-0.5 text-slate-400 hover:text-emerald-600 cursor-pointer shrink-0"
                  >
                    {isChecked ? (
                      <CheckSquare size={16} className="text-emerald-600" />
                    ) : (
                      <Square size={16} />
                    )}
                  </button>

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400 mb-1">
                      {issue && (
                        <span className="font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                          #{issue}
                        </span>
                      )}
                      {dateStr && <span>{dateStr}</span>}
                    </div>

                    <h3 className="font-bold text-slate-900 text-xs sm:text-sm mb-1 leading-snug line-clamp-2">
                      {decodeHtmlEntities(art.title || 'Untitled Report')}
                    </h3>

                    <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
                      {snippet}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* COLUMN 2 (5/12): Center AI Intelligence Brief */}
                {/* COLUMN 2 (5/12): Center AI Intelligence Brief */}
        <section className="lg:col-span-5 self-start bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200 bg-slate-50">
            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700">
              <Sparkles size={14} />
              AI Intelligence Brief
            </div>
            <span className="text-[11px] font-semibold bg-emerald-100/70 text-emerald-800 px-2.5 py-0.5 rounded-full">
              {checkedIds.length > 0
                ? `${checkedIds.length} Selected Issues`
                : `Top ${Math.min(5, filteredArticles.length)} Filtered Issues`}
            </span>
          </div>

          <div className="p-5 max-h-[82vh] overflow-y-auto">
            {has429Error ? (
              <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 space-y-2">
                <p className="font-semibold">
                  Too many reports selected for a single AI summary.
                </p>
                <p>
                  Check 2 to 5 specific reports on the left and click{' '}
                  <strong>Synthesize AI</strong> to generate a targeted brief.
                </p>
              </div>
            ) : aiBriefItem ? (
              <div className="prose prose-sm prose-slate max-w-none overflow-x-auto [&_table]:w-full [&_table]:text-xs [&_th]:px-2 [&_th]:py-1.5 [&_th]:text-left [&_td]:px-2 [&_td]:py-1.5 [&_td]:align-top">
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  components={{
                    a: ({ href, children, ...props }) => {
                      if (href?.startsWith('#source-')) {
                        const num = Number(href.replace('#source-', ''));
                        return (
                          <button
                            type="button"
                            onClick={() => handleCitationClick(num)}
                            title={`Open Source ${num} in Issue Reader`}
                            className="inline-flex items-center px-1.5 py-0.5 mx-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold text-xs hover:bg-emerald-600 hover:text-white transition-colors cursor-pointer"
                          >
                            {children}
                          </button>
                        );
                      }
                      return (
                        <a href={href} target="_blank" rel="noreferrer" {...props}>
                          {children}
                        </a>
                      );
                    },
                  }}
                >
                  {linkifySources(
                    normalizeCirecTables(
                      aiBriefItem.content || aiBriefItem.text || aiBriefItem.excerpt || ''
                    )
                  )}
                </ReactMarkdown>
              </div>
            ) : (
              <div className="text-xs text-slate-500 py-10 text-center space-y-2">
                <p>No AI synthesis loaded for this view yet.</p>
                <p>
                  Select up to 5 issues on the left or click{' '}
                  <strong>Synthesize AI</strong> above.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* COLUMN 3 (4/12): Right-Hand Full Issue Reader */}
        <aside className="lg:col-span-4 self-start bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200 bg-slate-50">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <BookOpen size={14} className="text-emerald-600" />
              Issue Reader
            </div>
            {activeArticle && (
              <span className="text-[11px] font-medium text-slate-500">
                {activeArticle.issue_no || activeArticle.issueNo
                  ? `Issue #${activeArticle.issue_no || activeArticle.issueNo}`
                  : 'Selected Report'}
              </span>
            )}
          </div>

          <div className="p-5 max-h-[82vh] overflow-y-auto">
            {activeArticle ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>{activeArticle.posted_date_raw || activeArticle.postedDateRaw || activeArticle.year}</span>
                  {activeArticle.url && (
                    <a
                      href={activeArticle.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-emerald-600 hover:underline"
                    >
                      Source <ExternalLink size={12} />
                    </a>
                  )}
                </div>

                <h2 className="text-base font-bold text-slate-900 leading-snug">
                  {decodeHtmlEntities(activeArticle.title || '')}
                </h2>

                <div className="prose prose-sm prose-slate max-w-none overflow-x-auto pt-3 border-t border-slate-100 [&_table]:w-full [&_table]:text-xs [&_th]:px-2 [&_th]:py-1 [&_th]:text-left [&_th:not(:first-child)]:text-right [&_td]:px-2 [&_td]:py-1 [&_td]:align-top [&_td:not(:first-child)]:text-right">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {activeArticle.is_locked
                      ? cleanSnippet(
                          activeArticle.content ||
                            activeArticle.text ||
                            activeArticle.excerpt ||
                            activeArticle.document ||
                            ''
                        )
                      : normalizeCirecTables(
                          activeArticle.content ||
                            activeArticle.text ||
                            activeArticle.excerpt ||
                            activeArticle.document ||
                            ''
                        )}
                  </ReactMarkdown>
                </div>


                {activeArticle.is_locked && (
                  <div className="mt-5 p-4 rounded-xl bg-amber-50/80 border border-amber-200 text-center space-y-2.5">
                    <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-900">
                      <Lock size={13} /> Subscriber-Only Full Report &amp; Data Tables
                    </div>
                    <p className="text-xs text-amber-800 leading-relaxed">
                      Log in with your CIREC subscriber credentials or register to unlock full issue text, capacity tables, and custom multi-issue AI synthesis.
                    </p>
                    <div className="flex items-center justify-center gap-2 pt-1">
                      <a
                        href="https://cirec.net"
                        target="_top"
                        className="px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors"
                      >
                        Log In
                      </a>
                      <a
                        href="https://cirec.net"
                        target="_top"
                        className="px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-colors"
                      >
                        Register / Subscribe
                      </a>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="text-xs text-slate-500 py-10 text-center">
                Click any report on the left to read its full text and tables.
              </div>
            )}
          </div>
        </aside>

      </div>
    </div>
  );
}




