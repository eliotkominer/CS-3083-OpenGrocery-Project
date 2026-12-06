import { useId, useState } from "react";

const EMPTY_STORE = {
  retailer_id: "",
  branch_name: "",
  street: "",
  city: "",
  state: "",
  zip_code: "",
  latitude: "",
  longitude: "",
};

function toDraft(store) {
  if (!store) return EMPTY_STORE;
  return Object.fromEntries(
    Object.keys(EMPTY_STORE).map((name) => [name, store[name] === null ? "" : String(store[name])]),
  );
}

// Add or edit a store. onSubmit receives the field values and resolves to
// true when the change was saved.
export default function StoreForm({ store, retailers, submitLabel, onSubmit, onCancel }) {
  const formId = useId();
  const [draft, setDraft] = useState(() => toDraft(store));
  const [saving, setSaving] = useState(false);
  const id = (name) => `${formId}-${name}`;

  function update(name) {
    return (event) => setDraft({ ...draft, [name]: event.target.value });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    const saved = await onSubmit({ ...draft, retailer_id: Number(draft.retailer_id) });
    setSaving(false);
    if (saved && !store) setDraft(EMPTY_STORE);
  }

  const coordinatesStarted = draft.latitude !== "" || draft.longitude !== "";

  return (
    <form className="store-form" onSubmit={handleSubmit}>
      <div>
        <label htmlFor={id("retailer")}>Retailer</label>
        <select id={id("retailer")} value={draft.retailer_id} onChange={update("retailer_id")} required>
          <option value="">Choose a retailer</option>
          {retailers.map((retailer) => (
            <option key={retailer.retailer_id} value={retailer.retailer_id}>{retailer.name}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={id("branch")}>Branch name (optional)</label>
        <input id={id("branch")} value={draft.branch_name} onChange={update("branch_name")} maxLength={100} />
      </div>
      <div>
        <label htmlFor={id("street")}>Street</label>
        <input id={id("street")} value={draft.street} onChange={update("street")} maxLength={100} required />
      </div>
      <div>
        <label htmlFor={id("city")}>City</label>
        <input id={id("city")} value={draft.city} onChange={update("city")} maxLength={100} required />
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
          required
        />
      </div>
      <div>
        <label htmlFor={id("zip")}>ZIP code</label>
        <input
          id={id("zip")}
          className="coordinate-input"
          value={draft.zip_code}
          onChange={update("zip_code")}
          inputMode="numeric"
          maxLength={10}
          pattern="\d{5}(-\d{4})?"
          title="Five digits, optionally followed by -1234"
          required
        />
      </div>
      <div>
        <label htmlFor={id("latitude")}>Latitude (optional)</label>
        <input
          id={id("latitude")}
          className="coordinate-input"
          type="number"
          inputMode="decimal"
          min="-90"
          max="90"
          step="0.000001"
          value={draft.latitude}
          onChange={update("latitude")}
          required={coordinatesStarted}
        />
      </div>
      <div>
        <label htmlFor={id("longitude")}>Longitude (optional)</label>
        <input
          id={id("longitude")}
          className="coordinate-input"
          type="number"
          inputMode="decimal"
          min="-180"
          max="180"
          step="0.000001"
          value={draft.longitude}
          onChange={update("longitude")}
          required={coordinatesStarted}
        />
      </div>
      <p className="store-form-hint">Give both coordinates or leave both blank.</p>
      <div className="store-filter-actions">
        <button type="submit" disabled={saving}>{saving ? "Saving…" : submitLabel}</button>
        {onCancel && <button type="button" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}
