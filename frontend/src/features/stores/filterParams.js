// Store lookup filters as they appear in the URL and the API query.

export const FILTER_NAMES = ["search", "retailer_id", "city", "state"];

export function emptyFilters() {
  return Object.fromEntries(FILTER_NAMES.map((name) => [name, ""]));
}

// The applied filters, read from the URL so a lookup can be shared or reloaded.
export function readFilters(searchParams) {
  return Object.fromEntries(FILTER_NAMES.map((name) => [name, searchParams.get(name) ?? ""]));
}

// Search parameters for the non-blank filters, trimmed.
export function filterQuery(filters) {
  const params = new URLSearchParams();
  for (const name of FILTER_NAMES) {
    const value = filters[name].trim();
    if (value) params.set(name, value);
  }
  return params;
}
