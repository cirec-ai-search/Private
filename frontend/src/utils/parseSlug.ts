export function parseSlug(slug: string) {
  if (!slug || slug === "undefined") {
    return {
      raw: slug,
      name: null,
      year: null,
      month: null,
    };
  }

  const parts = slug.split("-");

  // Must have exactly 3 parts: name-year-month
  if (parts.length < 3) {
    return {
      raw: slug,
      name: null,
      year: null,
      month: null,
    };
  }

  const month = parts.pop();      // last part
  const year = parts.pop();       // second last part
  const name = parts.join("-");   // preserve hyphens in producer/region

  // Validate year
  if (!year || isNaN(Number(year))) {
    return {
      raw: slug,
      name: null,
      year: null,
      month: null,
    };
  }

  // Validate name
  if (!name || name.trim() === "") {
    return {
      raw: slug,
      name: null,
      year: null,
      month: null,
    };
  }

  return {
    raw: slug,
    name,
    year,
    month,
  };
}

