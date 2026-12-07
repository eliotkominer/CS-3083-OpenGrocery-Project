import { useEffect, useId } from "react";
import { Link, useSearchParams } from "react-router";
import useApiData from "../../api/useApiData.js";
import LoadError from "../../components/LoadError.jsx";
import { filterQuery, readFilters } from "./filterParams.js";
import StoreFilters from "./StoreFilters.jsx";
import { storeAddress, storeLoadMessages, storeName } from "./storeText.js";
import "./Stores.css";

function StoreTable({ stores }) {
  const captionId = useId();

  return (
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
  );
}

function StoreResults({ path, filtered }) {
  const { status, data, error } = useApiData(path);

  if (status === "loading") return <p>Loading stores…</p>;
  if (status === "error") {
    return <LoadError error={error} messages={storeLoadMessages(error)} fallback="Could not load stores." />;
  }

  const { stores } = data;
  const count = `${stores.length} ${stores.length === 1 ? "store" : "stores"}`;

  return (
    <>
      <p role="status">
        {stores.length === 0
          ? (filtered ? "No stores match these filters." : "No stores are listed yet.")
          : `${count}${filtered ? " match" : ""}`}
      </p>
      {stores.length > 0 && <StoreTable stores={stores} />}
    </>
  );
}

export default function StoreLookup() {
  const [searchParams, setSearchParams] = useSearchParams();
  const retailers = useApiData("/api/retailers");
  const query = filterQuery(readFilters(searchParams)).toString();
  const path = query ? `/api/stores?${query}` : "/api/stores";

  useEffect(() => {
    document.title = "OpenGrocery | Stores";
  }, []);

  return (
    <section className="stores-page">
      <h2 tabIndex={-1}>Stores</h2>
      <p>Find grocery stores by retailer or location, then open one to see its latest prices.</p>
      <StoreFilters
        key={query}
        filters={readFilters(searchParams)}
        retailers={retailers}
        onApply={(filters) => setSearchParams(filterQuery(filters))}
      />
      <StoreResults key={path} path={path} filtered={query !== ""} />
    </section>
  );
}
