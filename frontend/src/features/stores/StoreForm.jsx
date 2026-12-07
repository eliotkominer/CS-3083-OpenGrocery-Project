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

// Form values are strings; missing values from the API become "".
function toDraft(store) {
  if (!store) return EMPTY_STORE;
  return Object.fromEntries(
    Object.keys(EMPTY_STORE).map((name) => [name, store[name] === null ? "" : String(store[name])]),
  );
}

function Field({ id, label, children }) {
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      {children}
    </div>
  );
}

// Add or edit a store. `store` is the store being edited, or absent for a new
// one. `onSubmit` receives the field values and resolves to true when the
// change was saved; a new-store form then clears itself.
export default function StoreForm({ store, retailers, submitLabel, onSubmit, onCancel }) {
  const formId = useId();
  const [draft, setDraft] = useState(() => toDraft(store));
  const [saving, setSaving] = useState(false);
  const id = (name) => `${formId}-${name}`;
  const coordinatesStarted = draft.latitude !== "" || draft.longitude !== "";

  function bind(name) {
    return { value: draft[name], onChange: (event) => setDraft({ ...draft, [name]: event.target.value }) };
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    const saved = await onSubmit({ ...draft, retailer_id: Number(draft.retailer_id) });
    setSaving(false);
    if (saved && !store) setDraft(EMPTY_STORE);
  }

  return (
    <form className="store-form" onSubmit={handleSubmit}>
      <Field id={id("retailer")} label="Retailer">
        <select id={id("retailer")} {...bind("retailer_id")} required>
          <option value="">Choose a retailer</option>
          {retailers.map((retailer) => (
            <option key={retailer.retailer_id} value={retailer.retailer_id}>{retailer.name}</option>
          ))}
        </select>
      </Field>
      <Field id={id("branch")} label="Branch name (optional)">
        <input id={id("branch")} {...bind("branch_name")} maxLength={100} />
      </Field>
      <Field id={id("street")} label="Street">
        <input id={id("street")} {...bind("street")} maxLength={100} required />
      </Field>
      <Field id={id("city")} label="City">
        <input id={id("city")} {...bind("city")} maxLength={100} required />
      </Field>
      <Field id={id("state")} label="State">
        <input
          id={id("state")}
          className="state-input"
          {...bind("state")}
          maxLength={2}
          pattern="[A-Za-z]{2}"
          title="Two-letter state code, such as NY"
          autoCapitalize="characters"
          required
        />
      </Field>
      <Field id={id("zip")} label="ZIP code">
        <input
          id={id("zip")}
          className="short-input"
          {...bind("zip_code")}
          inputMode="numeric"
          maxLength={10}
          pattern="\d{5}(-\d{4})?"
          title="Five digits, optionally followed by -1234"
          required
        />
      </Field>
      <Field id={id("latitude")} label="Latitude (optional)">
        <input
          id={id("latitude")}
          className="short-input"
          type="number"
          inputMode="decimal"
          min="-90"
          max="90"
          step="0.000001"
          {...bind("latitude")}
          required={coordinatesStarted}
        />
      </Field>
      <Field id={id("longitude")} label="Longitude (optional)">
        <input
          id={id("longitude")}
          className="short-input"
          type="number"
          inputMode="decimal"
          min="-180"
          max="180"
          step="0.000001"
          {...bind("longitude")}
          required={coordinatesStarted}
        />
      </Field>
      <p className="store-form-hint">Give both coordinates or leave both blank.</p>
      <div className="store-form-actions">
        <button type="submit" disabled={saving}>{saving ? "Saving…" : submitLabel}</button>
        {onCancel && <button type="button" onClick={onCancel} disabled={saving}>Cancel</button>}
      </div>
    </form>
  );
}
