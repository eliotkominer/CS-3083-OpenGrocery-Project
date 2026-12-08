import { useCallback, useEffect } from "react";
import { Link, useSearchParams } from "react-router";
import useApiData from "../../api/useApiData.js";
import LoadError from "../../components/LoadError.jsx";
import { filterQuery, readFilters } from "./filterParams.js";
import StoreFilters from "./StoreFilters.jsx";
import { storeAddress, storeLoadMessages, storeName } from "./storeText.js";
import "./Stores.css";

function StoreResults({ load, query }) {
  const { status, data, error, reload } = load;
  if (status === "loading") return <p role="status">Loading stores…</p>;
  if (status === "error") {
    return (
      <div className="retry-state">
        <LoadError error={error} messages={storeLoadMessages(error)} fallback="Could not load stores." />
        <button type="button" onClick={reload}>Try again</button>
      </div>
    );
  }

  const { stores } = data;
  const count = stores.length === 1 ? (query ? "1 store matches" : "1 store") : stores.length + (query ? " stores match" : " stores");
  return (
    <>
      <p className="results-count" role="status">
        {stores.length ? count : query ? "No stores match these filters." : "No stores are listed yet."}
      </p>
      {stores.length > 0 && (
        <ul className="store-results" role="list">
          {stores.map((store) => (
            <li className="store-result" key={store.store_id}>
              <div>
                <h2><Link to={{ pathname: "/stores/" + store.store_id, search: query }}>{storeName(store)}</Link></h2>
                <p>{storeAddress(store)}</p>
              </div>
              <p className="store-coverage">{store.priced_products} {store.priced_products === 1 ? "product" : "products"} with prices</p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function FilteredResults({ query }) {
  const load = useApiData("/api/stores?" + query);
  return <StoreResults load={load} query={query} />;
}

export default function StoreLookup() {
  const [params, setParams] = useSearchParams();
  const retailers = useApiData("/api/retailers");
  const locations = useApiData("/api/stores");
  const filters = readFilters(params);
  const query = filterQuery(filters).toString();
  const stores = locations.data?.stores;

  useEffect(() => { document.title = "OpenGrocery | Stores"; }, []);

  const update = useCallback((name, value) => {
    setParams((current) => {
      const next = { ...readFilters(current), [name]: value };
      if (name === "state" && value && next.city && !stores?.some(
        (store) => store.state === value && store.city.toLowerCase() === next.city.toLowerCase(),
      )) next.city = "";
      return filterQuery(next);
    }, { replace: name === "search" });
  }, [setParams, stores]);

  return (
    <section className="stores-page store-lookup">
      <h1 tabIndex={-1}>Stores</h1>
      <p className="page-intro">Find a branch by retailer or location, then see its latest recorded prices.</p>
      <StoreFilters filters={filters} retailers={retailers} locations={locations} onUpdate={update} onClear={() => setParams({})} />
      {query ? <FilteredResults key={query} query={query} /> : <StoreResults load={locations} query="" />}
    </section>
  );
}
