import Link from "next/link";

export default function MetadataCard({ item }: { item: any }) {
  const slug =
    item.slug ||
    `${(item.producer || "unknown")
      .toLowerCase()
      .replace(/\s+/g, "-")}-${item.year}-${item.month || "annual"}`;

  const name = item.producer || item.region || "Unknown";
  const displayMonth =
    item.month && item.month.trim() !== "" ? item.month : "Annual";
  const displayYear = item.year || "Unknown";

  return (
    <Link href={`/metadata/${slug}`}>
      <div className="card p-4 hover:shadow-md transition-shadow cursor-pointer h-full flex flex-col">
        <h3 className="font-semibold text-gray-900 mb-2">
          {name} — {displayMonth} {displayYear}
        </h3>

        <p className="text-sm text-gray-500 flex-1">{item.text}</p>

        <p className="text-xs text-gray-400 mt-2">
          Volume: {item.volume_kilotons} kt
        </p>

        {item.search_type && (
          <span className="inline-block mt-2 text-xs bg-brand-50 text-brand-700 px-2 py-0.5 rounded-full w-fit">
            {item.search_type}
          </span>
        )}
      </div>
    </Link>
  );
}








