import { useEffect, useId, useState } from "react";
import { Link, useSearchParams } from "react-router";
import useApiData from "../../api/useApiData.js";
import LoadError from "../../components/LoadError.jsx";
import { STORE_LOAD_MESSAGES, storeAddress, storeName } from "./storeText.js";
import "./Stores.css";

const FILTERS = ["search", "retailer_id", "city", "state"];

function readFilters(params) {
  return Object.fromEntries(FILTERS.map((name) => [name, params.get(name) ?? ""]));
}

function FilterForm({ filters, retailers, onApply }) {
  const ids = { search: useId(), retailer: useId(), city: useId(), state: useId() };
  const [draft, setDraft] = useState(filters);

  function update(name) {
    return (event) => setDraft({ ...draft, [name]: event.target.value });
  }

  function handleSubmit(event) {
    event.preventDefault();
    onApply(draft);
  }

  function handleClear() {
    const empty = readFilters(new URLSearchParams());
    setDraft(empty);
    onApply(empty);
  }

  return (
    <search>
      <form className="store-filters" onSubmit={handleSubmit}>
        <div>
          <label htmlFor={ids.search}>Search</label>
          <input
            id={ids.search}
            type="search"
            value={draft.search}
            onChange={update("search")}
            placeholder="Name, street, or ZIP"
            maxLength={100}
          />
        </div>
        <div>
          <label htmlFor={ids.retailer}>Retailer</label>
          <select id={ids.retailer} value={draft.retailer_id} onChange={update("retailer_id")}>
            <option value="">All retailers</option>
            {retailers.map((retailer) => (
              <option key={retailer.retailer_id} value={retailer.retailer_id}>
                {retailer.name} ({retailer.store_count} {retailer.store_count === 1 ? "store" : "stores"})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={ids.city}>City</label>
          <input id={ids.city} value={draft.city} onChange={update("city")} maxLength={100} />
        </div>
        <div>
          <label htmlFor={ids.state}>State</label>
          <input
            id={ids.state}
            className="state-input"
            value={draft.state}
            onChange={update("state")}
            maxLength={2}
            pattern="[A-Za-z]{2}"
            title="Two-letter state code, such as NY"
            autoCapitalize="characters"
          />
        </div>
        <div className="store-filter-actions">
          <button type="submit">Find stores</button>
          <button type="button" onClick={handleClear}>Clear</button>
        </div>
      </form>
    </search>
  );
}

function StoreResults({ path, filtered }) {
  const captionId = useId();
  const { status, data, error } = useApiData(path);

  if (status === "loading") return <p>Loading stores…</p>;
  if (status === "error") {
    return <LoadError error={error} messages={STORE_LOAD_MESSAGES} fallback="Could not load stores." />;
  }

  const { stores } = data;

  if (stores.length === 0) {
    return <p role="status">{filtered ? "No stores match these filters." : "No stores are listed yet."}</p>;
  }

  return (
    <>
      <p role="status">
        {stores.length} {stores.length === 1 ? "store" : "stores"}{filtered && " match"}
      </p>
      <div className="store-table-scroll" role="region" aria-labelledby={captionId} tabIndex={0}>
        <table>
          <caption id={captionId} className="visually-hidden">Stores</caption>
          <thead>
            <tr>
              <th scope="col">Store</th>
              <th scope="col">Address</th>
              <th scope="col">Store ID</th>
              <th scope="col">Products with prices</th>
            </tr>
          </thead>
          <tbody>
            {stores.map((store) => (
              <tr key={store.store_id}>
                <th scope="row">
                  <Link to={`/stores/${store.store_id}`}>{storeName(store)}</Link>
                </th>
                <td>{storeAddress(store)}</td>
                <td>{store.store_id}</td>
                <td>{store.priced_products}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export default function StoreLookup() {
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = readFilters(searchParams);
  const retailers = useApiData("/api/retailers");

  useEffect(() => {
    document.title = "OpenGrocery | Stores";
  }, []);

  function applyFilters(next) {
    const params = new URLSearchParams();
    for (const name of FILTERS) {
      const value = next[name].trim();
      if (value) params.set(name, value);
    }
    setSearchParams(params);
  }

  const query = new URLSearchParams(
    FILTERS.filter((name) => filters[name].trim()).map((name) => [name, filters[name].trim()]),
  ).toString();
  const path = query ? `/api/stores?${query}` : "/api/stores";

  return (
    <section className="stores-page">
      <h2 tabIndex={-1}>Stores</h2>
      <p>Find grocery stores by retailer or location, then open one to see its latest prices.</p>
      <FilterForm
        key={query}
        filters={filters}
        retailers={retailers.data?.retailers ?? []}
        onApply={applyFilters}
      />
      <StoreResults key={path} path={path} filtered={query !== ""} />
    </section>
  );
}
