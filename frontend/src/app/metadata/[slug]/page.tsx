import { parseSlug } from "../../../utils/parseSlug";

export default async function MetadataPage({ params }: { params: { slug: string } }) {
  const { slug } = params;

  // Hard stop for invalid slugs
  if (!slug || slug === "undefined" || slug.trim() === "") {
    return (
      <div className="max-w-3xl mx-auto py-10 px-4">
        <h1 className="text-2xl font-bold mb-4 text-red-600">Invalid metadata link</h1>
        <p className="text-gray-500">
          The metadata link is broken — slug was "undefined".
        </p>
      </div>
    );
  }

  // Parse the slug
  const parsed = parseSlug(slug);

  // Validate parsed fields
  const hasValidName =
    parsed.name && parsed.name.trim() !== "" && parsed.name !== "undefined";

  const hasValidYear =
    parsed.year && parsed.year.trim() !== "" && parsed.year !== "undefined";

  if (!hasValidName || !hasValidYear) {
    return (
      <div className="max-w-3xl mx-auto py-10 px-4">
        <h1 className="text-2xl font-bold mb-4 text-red-600">Invalid metadata link</h1>
        <p className="text-gray-500">
          The metadata link is broken — slug could not be parsed.
        </p>

        <pre className="mt-4 p-4 bg-gray-50 rounded border text-sm text-gray-700">
          {JSON.stringify({ raw: slug, parsed }, null, 2)}
        </pre>
      </div>
    );
  }

  // Safe values derived from slug mapping
  const safeName = parsed.name;
  const safeYear = parsed.year;
  const safeMonth =
    parsed.month && parsed.month.trim() !== "" ? parsed.month : "annual";

  // Build backend query parameters targeting the producer text context
  const searchProducerString = safeName.replace(/-/g, " ");
  
  let data = null;
  let connectionError = false;

  try {
    // 🔄 FETCH UPGRADE: Request a wider sample size (limit=20) to filter for exact timestamp rows
    const res = await fetch(
      `http://localhost:8001/api/search?q=${encodeURIComponent(searchProducerString)}&limit=20`,
      { cache: "no-store" }
    );

    if (res.ok) {
      const json = await res.json();
      const resultsArray = json.results || [];
      
      // 🎯 STRICT ID FILTERING MATCH: Ensure we extract the explicit month and year row sequence
      const exactMatch = resultsArray.find((r: any) => {
        const matchesYear = intValueMatch(r.year, safeYear);
        const matchesMonth = stringValueMatch(r.month, safeMonth);
        return matchesYear && matchesMonth;
      });

      // Assign the exact match if it exists; otherwise remain null to avoid fuzzy year bleed-through
      data = exactMatch || null;
    }
  } catch (err) {
    console.error("[Next.js Server Page] Direct fetch failure over port 8001:", err);
    connectionError = true;
  }

  const displayMonth = safeMonth === "annual" ? "Annual" : safeMonth;

  return (
    <div className="max-w-3xl mx-auto py-10 px-4">
      <h1 className="text-2xl font-bold mb-4 text-gray-900">
        {safeName.replace(/-/g, " ").toUpperCase()} — {displayMonth} {safeYear}
      </h1>

      {/* 🧹 Hiding debug signature block panel from production UI look. 
          Uncomment this block below if you ever need to inspect slug fields again.
      <div className="mb-6 p-4 bg-gray-50 rounded border">
        <h2 className="font-semibold mb-2 text-sm text-gray-700">Parsed Slug Signature</h2>
        <pre className="text-xs text-gray-600 bg-white p-2 rounded border">
          {JSON.stringify({ raw: slug, parsed }, null, 2)}
        </pre>
      </div> 
      */}

      {connectionError && (
        <div className="p-4 mb-4 bg-amber-50 text-amber-800 rounded border border-amber-200 text-sm">
          ⚠️ <strong>Network Connection Warning:</strong> Could not connect to the backend metrics server on port 8001. Verify Uvicorn is active.
        </div>
      )}

      {!data && !connectionError && (
        <p className="text-gray-500 bg-gray-50 p-6 text-center rounded border">
          No detailed production or export data records found for {safeName.replace(/-/g, " ")} in {displayMonth} {safeYear}.
        </p>
      )}

      {data && (
        <div className="space-y-6">
          {data.text && (
            <div className="p-4 bg-white rounded shadow border border-gray-100">
              <h2 className="font-semibold mb-2 text-gray-800">Summary Context</h2>
              <p className="text-sm text-gray-600 leading-relaxed">{data.text}</p>
            </div>
          )}

          {/* Production Data Matrix Table */}
          <div className="p-4 bg-white rounded shadow border border-gray-100">
            <h2 className="font-semibold mb-3 text-gray-800">Production Metrics</h2>

            <table className="w-full text-sm border-collapse">
              <tbody>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 font-medium text-gray-500 w-1/3">Producer</td>
                  <td className="py-2.5 text-gray-900 font-semibold">{data.producer}</td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 font-medium text-gray-500">Region</td>
                  <td className="py-2.5 text-gray-700">{data.region}</td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 font-medium text-gray-500">Month</td>
                  <td className="py-2.5 text-gray-700">{data.month}</td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-2.5 font-medium text-gray-500">Year</td>
                  <td className="py-2.5 text-gray-700">{data.year}</td>
                </tr>
                <tr>
                  <td className="py-2.5 font-medium text-gray-500">Volume Output</td>
                  <td className="py-2.5 text-brand-600 font-bold text-base">
                    {data.volume_kilotons} kt
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

// Helper alignment methods for safe metadata key filtering mutations
function intValueMatch(dbValue: any, targetValue: string | number): boolean {
  if (!dbValue) return false;
  return parseInt(dbValue, 10) === parseInt(targetValue as string, 10);
}

function stringValueMatch(dbValue: any, targetValue: string): boolean {
  if (!dbValue) return false;
  const standardDb = String(dbValue).trim().toLowerCase();
  const standardTarget = String(targetValue).trim().toLowerCase();
  
  // Standardizes month matches regardless of "Jun" vs "June" abbreviations
  if (standardTarget.startsWith("jun") && standardDb.startsWith("jun")) return true;
  return standardDb === standardTarget;
}







