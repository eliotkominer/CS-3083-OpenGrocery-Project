import { useEffect } from "react";
import { Link } from "react-router";
import useApiData from "../../api/useApiData.js";
import LoadError from "../../components/LoadError.jsx";
import Notice from "../../components/Notice.jsx";
import ProductTable from "./ProductTable.jsx";
import useAdminActionNotice from "./useAdminActionNotice.js";
import "./AdminManagement.css";

const PRICES_API = "/api/admin/prices";

function PriceEntry({ action }) {
  const catalog = useApiData("/api/products");
  const storeOptions = useApiData(`${PRICES_API}/store-options`);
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
            <small id="time-hint">Use the database’s local time. Leave blank to use the current database time.</small>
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
      <h3 id="price-entry-heading">Record a price</h3>
      <Notice notice={notice} />
      {form}
    </section>
  );
}

function Observations({ rows, attributed = false }) {
  const headingId = attributed ? "attributed-prices" : "unattributed-prices";
  return (
    <section className="admin-section">
      <h3 id={headingId}>{attributed ? "Attributed observations" : "Unattributed observations"}</h3>
      {rows.length === 0 ? <p>No {attributed ? "attributed" : "unattributed"} observations.</p> : (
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
                    <small>{[row.brand, row.variant, `${row.package_size} ${row.unit}`].filter(Boolean).join(" · ")}</small>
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

function PriceInspection() {
  const { status, data } = useApiData(PRICES_API);
  if (status === "loading") return <p className="admin-section">Loading price observations…</p>;
  if (status === "error") return <LoadError fallback="Could not load price observations." />;

  return (
    <>
      <Observations rows={data.attributed} attributed />
      <Observations rows={data.unattributed} />
      <section className="admin-section">
        <h3 id="products-without-prices">Products without prices</h3>
        {data.products_without_prices.length > 0
          ? <ProductTable products={data.products_without_prices} labelledBy="products-without-prices" />
          : <p>Every product has at least one recorded price.</p>}
      </section>
    </>
  );
}

export default function AdminPrices() {
  const action = useAdminActionNotice("prices");
  useEffect(() => {
    document.title = "OpenGrocery | Price management";
  }, []);

  return (
    <section className="admin-management">
      <h2 tabIndex={-1}>Price management</h2>
      <PriceEntry action={action} />
      <PriceInspection key={action.revision} />
    </section>
  );
}
