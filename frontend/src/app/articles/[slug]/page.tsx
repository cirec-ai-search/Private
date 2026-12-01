"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { Lock, Tag, Calendar, ChevronLeft } from "lucide-react";
import { articlesApi } from "@/api.client";
import { useAuthStore } from "@/lib/store";
import toast from "react-hot-toast";

export default function ArticlePage() {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();
  const { user } = useAuthStore();
  const [article, setArticle] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!slug) return;
    articlesApi.get(slug)
      .then((r) => setArticle(r.data))
      .catch(() => toast.error("Intelligence document abstract not found."))
      .finally(() => setLoading(false));
  }, [slug]);

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto py-10 px-6 animate-pulse">
        <div className="h-6 bg-slate-200 rounded-md w-24 mb-4" />
        <div className="h-10 bg-slate-200 rounded-md w-3/4 mb-6" />
        <div className="h-4 bg-slate-200 rounded-md w-1/2 mb-10" />
        <div className="space-y-3">
          <div className="h-4 bg-slate-200 rounded-md w-full" />
          <div className="h-4 bg-slate-200 rounded-md w-full" />
          <div className="h-4 bg-slate-200 rounded-md w-5/6" />
        </div>
      </div>
    );
  }

  if (!article) {
    return (
      <div className="text-center py-20 text-slate-400 text-sm font-medium">
        Intelligence document abstract not found.
      </div>
    );
  }

  const isLocked = !article.content;

  // Safeguard array checks for tags
  const renderTags = () => {
    if (!article.tags) return null;
    const tagArray = Array.isArray(article.tags) 
      ? article.tags 
      : String(article.tags).split(",").map(t => t.strip ? t.strip() : t);
    
    const validTags = tagArray.filter(t => t && String(t).trim() !== "");
    if (validTags.length === 0) return null;

    return (
      <span className="flex items-center gap-1.5 border-l border-slate-200 pl-4 h-4 text-slate-400 font-medium">
        <Tag size={13} className="text-slate-400" />
        <span className="text-slate-500">{validTags.join(", ")}</span>
      </span>
    );
  };

  const formatDisplayDate = (rawDate?: string) => {
    if (!rawDate) return "Historic Ledger";
    try {
      const dateObj = new Date(rawDate);
      if (isNaN(dateObj.getTime())) return rawDate;
      return dateObj.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    } catch {
      return rawDate;
    }
  };

  return (
    <div className="max-w-4xl mx-auto py-10 px-6">
      {/* Return to Desk Button */}
      <button
        onClick={() => router.push("/articles")}
        className="flex items-center gap-1.5 text-xs font-bold text-slate-400 hover:text-emerald-500 uppercase tracking-wider mb-6 transition-colors group cursor-pointer"
      >
        <ChevronLeft size={16} className="transition-transform group-hover:-translate-x-0.5" />
        <span>Intelligence Desk</span>
      </button>

      <article>
        {/* Category Badge */}
        {article.category && (
          <span className="inline-block text-xs font-bold bg-slate-100 border border-slate-200 text-slate-600 px-3 py-1 rounded-md mb-4 uppercase tracking-wide border-solid">
            {article.category}
          </span>
        )}

        {/* Title */}
        <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight leading-tight mb-4">
          {article.title}
        </h1>

        {/* Metadata Bar */}
        <div className="flex items-center gap-4 text-xs mb-8 flex-wrap">
          <span className="flex items-center gap-1.5 font-semibold text-emerald-500">
            <Calendar size={13} />
            <span>Published: {formatDisplayDate(article.published_date || article.date || article.created_at)}</span>
          </span>
          {renderTags()}
        </div>

        {/* Summary Executive Block */}
        {article.summary && (
          <div className="text-base text-slate-600 leading-relaxed mb-8 border-l-4 border-emerald-500/30 pl-4 py-0.5 italic">
            {article.summary}
          </div>
        )}

        {/* Dynamic Security Lock Verification Toggle Container */}
        {isLocked ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center mt-6 border-solid shadow-sm max-w-2xl mx-auto">
            <Lock size={30} className="mx-auto text-slate-300 mb-4" />
            <h2 className="text-lg font-bold text-slate-900 tracking-tight mb-1.5">
              Full Intelligence Access Required
            </h2>
            <p className="text-sm text-slate-500 leading-normal max-w-md mx-auto mb-6">
              Contact an administrator to unlock full clear text access to this document node profile and deep vector semantic queries.
            </p>
            {!user && (
              <p className="text-xs text-slate-400">
                Already registered?{" "}
                <a href="/auth/login" className="text-emerald-500 hover:text-emerald-600 font-bold underline transition-colors">
                  Log in
                </a>
              </p>
            )}
          </div>
        ) : (
          /* FIXED: Monospace text block environment forces raw ASCII data columns to align seamlessly */
          <div className="font-mono text-sm leading-relaxed text-slate-800 whitespace-pre-wrap bg-slate-50 border border-slate-100 rounded-xl p-6 border-solid overflow-x-auto shadow-inner">
            {article.content || "No record content extracted."}
          </div>
        )}
      </article>
    </div>
  );
}

