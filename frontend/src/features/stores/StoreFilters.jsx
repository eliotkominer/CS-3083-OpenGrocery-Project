import { useId, useState } from "react";
import { emptyFilters } from "./filterParams.js";

function RetailerSelect({ id, value, retailers, onChange }) {
  const unavailable = retailers.status === "error";

  return (
    <>
      <select id={id} value={value} onChange={onChange} disabled={unavailable}>
        <option value="">All retailers</option>
        {(retailers.data?.retailers ?? []).map((retailer) => (
          <option key={retailer.retailer_id} value={retailer.retailer_id}>
            {retailer.name} ({retailer.store_count} {retailer.store_count === 1 ? "store" : "stores"})
          </option>
        ))}
      </select>
      {unavailable && (
        <p role="alert" className="field-error">
          Could not load retailers, so this filter is unavailable. The other filters still work.
        </p>
      )}
    </>
  );
}

// Store lookup filters. `filters` holds the applied values; the form keeps
// its own draft until submitted. `retailers` is the useApiData result for
// /api/retailers.
export default function StoreFilters({ filters, retailers, onApply }) {
  const formId = useId();
  const [draft, setDraft] = useState(filters);
  const id = (name) => `${formId}-${name}`;

  function update(name) {
    return (event) => setDraft({ ...draft, [name]: event.target.value });
  }

  function handleSubmit(event) {
    event.preventDefault();
    onApply(draft);
  }

  function handleClear() {
    setDraft(emptyFilters());
    onApply(emptyFilters());
  }

  return (
    <search>
      <form className="store-filters" onSubmit={handleSubmit}>
        <div>
          <label htmlFor={id("search")}>Search</label>
          <input
            id={id("search")}
            type="search"
            value={draft.search}
            onChange={update("search")}
            placeholder="Name, street, or ZIP"
            maxLength={100}
          />
        </div>
        <div>
          <label htmlFor={id("retailer")}>Retailer</label>
          <RetailerSelect
            id={id("retailer")}
            value={draft.retailer_id}
            retailers={retailers}
            onChange={update("retailer_id")}
          />
        </div>
        <div>
          <label htmlFor={id("city")}>City</label>
          <input id={id("city")} value={draft.city} onChange={update("city")} maxLength={100} />
        </div>
        <div>
          <label htmlFor={id("state")}>State</label>
          <input
            id={id("state")}
            className="state-input"
            value={draft.state}
            onChange={update("state")}
            maxLength={2}
            pattern="[A-Za-z]{2}"
            title="Two-letter state code, such as NY"
            autoCapitalize="characters"
          />
        </div>
        <div className="store-form-actions">
          <button type="submit">Find stores</button>
          <button type="button" onClick={handleClear}>Clear</button>
        </div>
      </form>
    </search>
  );
}
