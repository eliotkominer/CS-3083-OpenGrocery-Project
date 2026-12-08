import { useEffect, useId, useState } from "react";

function LocationSelect({ label, value, options, onChange, disabled = false }) {
  const id = useId();
  return (
    <div className="filter-field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)}>
        <option value="">All {label === "City" ? "cities" : "states"}</option>
        {value && !options.some((option) => option.value === value) && <option value={value}>{value} (unavailable)</option>}
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </div>
  );
}

export default function StoreFilters({ filters, retailers, locations, onUpdate, onClear }) {
  const searchId = useId();
  const retailerId = useId();
  const [draft, setDraft] = useState(filters.search);
  const [appliedSearch, setAppliedSearch] = useState(filters.search);
  if (filters.search !== appliedSearch) {
    setAppliedSearch(filters.search);
    setDraft(filters.search);
  }

  useEffect(() => {
    if (draft.trim() === filters.search.trim()) return;
    const delay = setTimeout(() => onUpdate("search", draft), 300);
    return () => clearTimeout(delay);
  }, [draft, filters.search, onUpdate]);

  const stores = locations.data?.stores ?? [];
  const state = filters.state.toUpperCase();
  const states = [...new Set(stores.map((store) => store.state))].sort().map((value) => ({ value, label: value }));
  const citiesByValue = new Map();
  for (const store of stores) {
    if (!state || store.state === state) citiesByValue.set(store.city.toLowerCase(), store.city);
  }
  const cities = [...citiesByValue].sort((a, b) => a[1].localeCompare(b[1])).map(([value, label]) => ({ value, label }));
  const retailerOptions = retailers.data?.retailers ?? [];

  return (
    <search>
      <form className="filter-bar store-filters" onSubmit={(event) => {
        event.preventDefault();
        onUpdate("search", draft);
      }}>
        <div className="filter-field filter-search">
          <label htmlFor={searchId}>Search</label>
          <input id={searchId} type="search" value={draft}
            onChange={(event) => setDraft(event.target.value)} placeholder="Name, street, or ZIP" maxLength={100} />
        </div>
        <div className="filter-field">
          <label htmlFor={retailerId}>Retailer</label>
          <select id={retailerId} value={filters.retailer_id} disabled={retailers.status !== "ready"}
            onChange={(event) => onUpdate("retailer_id", event.target.value)}>
            <option value="">All retailers</option>
            {filters.retailer_id && !retailerOptions.some((retailer) => String(retailer.retailer_id) === filters.retailer_id) && (
              <option value={filters.retailer_id}>Unknown retailer</option>
            )}
            {retailerOptions.map((retailer) => (
              <option key={retailer.retailer_id} value={retailer.retailer_id}>
                {retailer.name} ({retailer.store_count} {retailer.store_count === 1 ? "store" : "stores"})
              </option>
            ))}
          </select>
        </div>
        <LocationSelect label="State" value={state} options={states} disabled={locations.status !== "ready"} onChange={(value) => onUpdate("state", value)} />
        <LocationSelect label="City" value={filters.city.toLowerCase()} options={cities} disabled={locations.status !== "ready"} onChange={(value) => onUpdate("city", value)} />
        <button type="button" onClick={() => { setDraft(""); onClear(); }}>Clear filters</button>
      </form>
      {retailers.status === "error" && <p role="alert" className="field-error">Could not load retailers, so this filter is unavailable.</p>}
      {locations.status === "error" && <p role="alert" className="field-error">Could not load location choices. Text search is still available.</p>}
    </search>
  );
}
