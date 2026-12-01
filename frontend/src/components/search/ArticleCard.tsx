import Link from "next/link";

interface ArticleCardProps {
  article: any;
  isSelected?: boolean;
  onToggleSelect?: (id: string) => void;
}

export default function ArticleCard({
  article,
  isSelected = false,
  onToggleSelect,
}: ArticleCardProps) {
  return (
    <div
      className={`card p-4 transition-all flex items-start gap-3 border rounded-lg ${
        isSelected
          ? "border-blue-600 bg-blue-50/40 shadow-sm"
          : "border-gray-200 bg-white hover:shadow-md"
      }`}
    >
      {onToggleSelect && (
        <input
          type="checkbox"
          checked={isSelected}
          onChange={() => onToggleSelect(article.id || article.slug)}
          aria-label={`Select ${article.title} for AI brief`}
          className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
        />
      )}

      <Link
        href={`/articles/${article.slug}`}
        className="flex-1 flex flex-col cursor-pointer"
      >
        <div className="text-xs text-gray-400 mb-1">
          {article.issue_number && `Issue #${article.issue_number} • `}
          {article.published_at || article.date}
        </div>

        <h3 className="font-semibold text-gray-900 mb-1.5 hover:text-blue-600 transition-colors">
          {article.title}
        </h3>

        <p className="text-sm text-gray-500 line-clamp-2">
          {article.summary}
        </p>
      </Link>
    </div>
  );
}




