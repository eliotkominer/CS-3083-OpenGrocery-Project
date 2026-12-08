import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import useApiData from "../../api/useApiData.js";
import LoadError from "../../components/LoadError.jsx";
import Notice from "../../components/Notice.jsx";
import ProductTable from "./ProductTable.jsx";
import useAdminActionNotice from "./useAdminActionNotice.js";
import "./AdminManagement.css";
import formatQuantity from "../lists/formatQuantity.js";

const PRICES_API = "/api/admin/prices";

function PriceEntry({ action }) {
  const catalog = useApiData("/api/products");
  const storeOptions = useApiData("/api/stores");
  const { notice, reportInvalid, save, saving } = action;

  async function recordPrice(event) {
    event.preventDefault();
    if (saving) return;

    const form = event.currentTarget;
    const body = Object.fromEntries(new FormData(form));
    if (body.observed_at === "") delete body.observed_at;

    const saved = await save(PRICES_API, { method: "POST", body }, () => "Price recorded.");
    if (saved && form.isConnected) {
      form.elements.namedItem("price").value = "";
      form.elements.namedItem("observed_at").value = "";
    }
  }

  let form;
  if (catalog.status === "error" || storeOptions.status === "error") {
    form = <LoadError fallback="Could not load the products or stores needed to record a price." />;
  } else if (catalog.status === "loading" || storeOptions.status === "loading") {
    form = <p>Loading products and stores…</p>;
  } else if (!catalog.data.products.length || !storeOptions.data.stores.length) {
    form = <p>A product and a store are needed before you can record a price.</p>;
  } else {
    form = (
      <form method="post" className="admin-form" aria-labelledby="price-entry-heading" onSubmit={recordPrice} onInvalid={reportInvalid}>
        <fieldset disabled={saving} className="admin-fields">
          <legend className="visually-hidden">Price details</legend>
          <div className="admin-field">
            <label htmlFor="price-product">Product <span aria-hidden="true">*</span></label>
            <select id="price-product" name="product_id" defaultValue="" required>
              <option value="" disabled>Select a product</option>
              {catalog.data.products.map((product) => (
                <option key={product.product_id} value={product.product_id}>
                  {[product.name, product.brand, product.variant, `${product.package_size} ${product.unit}`, `#${product.product_id}`].filter(Boolean).join(" · ")}
                </option>
              ))}
            </select>
          </div>
          <div className="admin-field">
            <label htmlFor="price-store">Store <span aria-hidden="true">*</span></label>
            <select id="price-store" name="store_id" defaultValue="" required>
              <option value="" disabled>Select a store</option>
              {storeOptions.data.stores.map((store) => (
                <option key={store.store_id} value={store.store_id}>
                  {[store.retailer_name, store.branch_name, store.street, `${store.city}, ${store.state}`].filter(Boolean).join(" · ")}
                </option>
              ))}
            </select>
          </div>
          <div className="admin-field">
            <label htmlFor="observation-price">Price ($) <span aria-hidden="true">*</span></label>
            <input id="observation-price" name="price" inputMode="decimal" required aria-describedby="price-hint" />
            <small id="price-hint">Enter up to two decimal places.</small>
          </div>
          <div className="admin-field">
            <label htmlFor="observation-time">Observation date and time (optional)</label>
            <input id="observation-time" name="observed_at" type="datetime-local" aria-describedby="time-hint" />
            <small id="time-hint">Use the database’s local time; future times are refused. Leave blank to use the current database time.</small>
          </div>
        </fieldset>
        <button className="account-button account-primary" type="submit" disabled={saving}>
          {saving ? "Recording…" : "Record price"}
        </button>
      </form>
    );
  }

  return (
    <section className="admin-panel">
      <h2 id="price-entry-heading">Record a price</h2>
      <Notice notice={notice} />
      {form}
    </section>
  );
}

function Observations({ rows, hasObservations, attributed = false }) {
  const headingId = attributed ? "attributed-prices" : "unattributed-prices";
  const kind = attributed ? "attributed" : "unattributed";
  return (
    <section className="admin-section">
      <h2 id={headingId}>{attributed ? "Attributed observations" : "Unattributed observations"}</h2>
      {rows.length === 0 ? (
        <p role="status">No {kind} observations{hasObservations ? " match these filters." : "."}</p>
      ) : (
        <div className="admin-table-scroll observations" role="region" aria-labelledby={headingId} tabIndex={0}>
          <table aria-labelledby={headingId}>
            <thead>
              <tr>
                <th scope="col">Product</th>
                <th scope="col">Store</th>
                <th scope="col">Price</th>
                <th scope="col">Observed at</th>
                {attributed && <th scope="col">Submitted by</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.price_record_id}>
                  <th scope="row">
                    <Link to={`/products/${row.product_id}`}>{row.product_name}</Link>
                    <small>{[row.brand, row.variant, `${formatQuantity(row.package_size)} ${row.unit}`].filter(Boolean).join(" · ")}</small>
                  </th>
                  <td>
                    {row.retailer_name}
                    <small>{[row.branch_name, row.street, `${row.city}, ${row.state}`].filter(Boolean).join(" · ")}</small>
                  </td>
                  <td className="admin-price">${row.price}</td>
                  <td>
                    <time dateTime={row.observed_at}>{row.observed_at.replace("T", " ")}</time>
                    <small>Record #{row.price_record_id}</small>
                  </td>
                  {attributed && <td>{row.submitted_by}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

const emptyFilters = { product: "", store: "", from: "", to: "", attribution: "" };

function ObservationFilters({ data, filters, update, clear, invalidRange }) {
  const productFilter = useRef(null);
  const products = new Map();
  const stores = new Map();
  for (const row of [...data.attributed, ...data.unattributed]) {
    products.set(row.product_id, [row.product_name, row.brand, row.variant, `${formatQuantity(row.package_size)} ${row.unit}`, `#${row.product_id}`].filter(Boolean).join(" · "));
    stores.set(row.store_id, [row.retailer_name, row.branch_name, row.street, `${row.city}, ${row.state}`].filter(Boolean).join(" · "));
  }
  const entries = (options) => [...options].sort((a, b) => a[1].localeCompare(b[1]));

  return (
    <search aria-label="Price observation filters">
      <div className="filter-bar">
        <div className="filter-field">
          <label htmlFor="price-filter-product">Filter by product</label>
          <select id="price-filter-product" ref={productFilter} value={filters.product} onChange={(event) => update("product", event.target.value)}>
            <option value="">All products</option>
            {entries(products).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </div>
        <div className="filter-field">
          <label htmlFor="price-filter-store">Filter by store</label>
          <select id="price-filter-store" value={filters.store} onChange={(event) => update("store", event.target.value)}>
            <option value="">All stores</option>
            {entries(stores).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </div>
        <div className="filter-field">
          <label htmlFor="price-filter-from">Observed from</label>
          <input id="price-filter-from" type="date" value={filters.from}
            aria-describedby={invalidRange ? "price-range-error" : undefined} onChange={(event) => update("from", event.target.value)} />
        </div>
        <div className="filter-field">
          <label htmlFor="price-filter-to">Observed through</label>
          <input id="price-filter-to" type="date" value={filters.to}
            aria-describedby={invalidRange ? "price-range-error" : undefined} onChange={(event) => update("to", event.target.value)} />
        </div>
        <div className="filter-field">
          <label htmlFor="price-filter-attribution">Attribution</label>
          <select id="price-filter-attribution" value={filters.attribution} onChange={(event) => update("attribution", event.target.value)}>
            <option value="">All observations</option>
            <option value="attributed">Attributed</option>
            <option value="unattributed">Unattributed</option>
          </select>
        </div>
        {Object.values(filters).some(Boolean) && (
          <button type="button" onClick={() => { clear(); productFilter.current?.focus(); }}>Clear filters</button>
        )}
      </div>
      {invalidRange && <p id="price-range-error" role="alert" className="notice notice-error">Use a start date on or before the end date.</p>}
    </search>
  );
}


function PriceInspection({ filters, update, clear, revision }) {
  const { status, data, refreshError, reload } = useApiData(PRICES_API);
  const loadedRevision = useRef(revision);
  useEffect(() => {
    if (revision === loadedRevision.current) return;
    loadedRevision.current = revision;
    void reload();
  }, [reload, revision]);

  if (status === "loading") return <p className="admin-section">Loading price observations…</p>;
  if (status === "error") return <LoadError fallback="Could not load price observations." />;

  const invalidRange = Boolean(filters.from && filters.to && filters.from > filters.to);
  function matching(row) {
    const date = row.observed_at.split("T")[0];
    return (!filters.product || String(row.product_id) === filters.product)
      && (!filters.store || String(row.store_id) === filters.store)
      && (invalidRange || ((!filters.from || date >= filters.from) && (!filters.to || date <= filters.to)));
  }

  const attributed = data.attributed.filter(matching);
  const unattributed = data.unattributed.filter(matching);

  return (
    <>
      {refreshError && <LoadError fallback="Could not refresh observations. Reload the page for the latest prices." />}
      <ObservationFilters data={data} filters={filters} update={update} clear={clear} invalidRange={invalidRange} />
      {filters.attribution !== "unattributed" && (
        <Observations rows={attributed} hasObservations={data.attributed.length > 0} attributed />
      )}
      {filters.attribution !== "attributed" && (
        <Observations rows={unattributed} hasObservations={data.unattributed.length > 0} />
      )}
      <section className="admin-section">
        <h2 id="products-without-prices">Products without prices</h2>
        {data.products_without_prices.length > 0
          ? <ProductTable products={data.products_without_prices} labelledBy="products-without-prices" />
          : <p>Every product has at least one recorded price.</p>}
      </section>
    </>
  );
}

export default function AdminPrices() {
  const action = useAdminActionNotice("prices");
  const [filters, setFilters] = useState(emptyFilters);
  useEffect(() => {
    document.title = "OpenGrocery | Price management";
  }, []);

  return (
    <section className="admin-management">
      <h1 tabIndex={-1}>Price management</h1>
      <PriceEntry action={action} />
      <PriceInspection revision={action.revision} filters={filters}
        update={(name, value) => setFilters((current) => ({ ...current, [name]: value }))}
        clear={() => setFilters(emptyFilters)} />
    </section>
  );
}
