import { useEffect, useId } from "react";
import { Link, useLocation, useParams } from "react-router";
import useApiData from "../../api/useApiData.js";
import LoadError from "../../components/LoadError.jsx";
import formatQuantity from "../lists/formatQuantity.js";
import { storeAddress, storeName } from "../stores/storeText.js";
import "./ProductPriceComparison.css";

function HistoryLink({ observation, origin }) {
  return (
    <Link className="history-link" to={"/stores/" + observation.store_id + "/products/" + origin.productId}
      state={origin} aria-label={"Price history at " + storeName(observation)}>
      Price history
    </Link>
  );
}

function PriceTable({ prices, origin }) {
  const captionId = useId();
  const lowestPrice = prices[0].price;
  return (
    <div className="price-table-scroll wide-view" role="region" aria-labelledby={captionId} tabIndex={0}>
      <table>
        <caption id={captionId}>Latest recorded prices</caption>
        <thead>
          <tr>
            <th scope="col">Store</th>
            <th scope="col">Address</th>
            <th scope="col">Price</th>
            <th scope="col">Observed on</th>
          </tr>
        </thead>
        <tbody>
          {prices.map((observation) => (
            <tr key={observation.store_id}>
              <th scope="row">{storeName(observation)}<HistoryLink observation={observation} origin={origin} /></th>
              <td>{storeAddress(observation)}</td>
              <td>
                <span className="amount">${observation.price}</span>
                {observation.price === lowestPrice && <strong className="result-badge">Lowest recorded price</strong>}
              </td>
              <td><time dateTime={observation.observed_at}>{observation.observed_at.split("T")[0]}</time></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PriceCards({ prices, packageLabel, origin }) {
  return (
    <div className="narrow-view">
      <h2>Latest recorded prices</h2>
      <ul className="record-list" role="list">
        {prices.map((observation) => (
          <li key={observation.store_id}>
            <div className="record-heading">
              <h3>{storeName(observation)}</h3>
              <span className="amount">${observation.price}</span>
            </div>
            <p>{storeAddress(observation)}</p>
            <p className="record-meta">{packageLabel} · Observed <time dateTime={observation.observed_at}>{observation.observed_at.split("T")[0]}</time></p>
            {observation.price === prices[0].price && <strong className="result-badge">Lowest recorded price</strong>}
            <HistoryLink observation={observation} origin={origin} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function PriceResults({ productId, search, listId }) {
  const { status, data, error, reload } = useApiData("/api/products/" + encodeURIComponent(productId) + "/prices");
  const { product, prices = [] } = data ?? {};
  const packageLabel = product ? formatQuantity(product.package_size) + " " + product.unit : "";
  const name = product?.name;
  const messages = { 400: "Invalid product ID.", 404: "Product not found." };
  const origin = { from: "comparison", productId, search, listId };

  useEffect(() => {
    document.title = name ? "OpenGrocery | " + name + " — Price Comparison" : "OpenGrocery | Price Comparison";
  }, [name]);

  return (
    <>
      <h1 tabIndex={-1}>{name ?? "Product price comparison"}</h1>
      {product && <p className="page-intro product-summary">{[product.brand, product.variant, packageLabel].filter(Boolean).map((detail, i) => (
        <span key={i}>{i > 0 && " · "}<span>{detail}</span></span>
      ))}</p>}
      {status === "loading" && <p role="status">Loading prices…</p>}
      {status === "error" && (
        <div className="retry-state">
          <LoadError error={error} messages={messages} fallback="Could not load product prices." />
          {!messages[error?.status] && <button type="button" onClick={reload}>Try again</button>}
        </div>
      )}
      {status === "ready" && (prices.length ? (
        <>
          <PriceTable prices={prices} origin={origin} />
          <PriceCards prices={prices} packageLabel={packageLabel} origin={origin} />
        </>
      ) : <p role="status">No recorded prices.</p>)}
    </>
  );
}

export default function ProductPriceComparison() {
  const { productId } = useParams();
  const { search, state } = useLocation();
  let back = { pathname: "/products", search };
  let backLabel = "Back to products";
  if (Number.isInteger(state?.listId) && state.listId > 0) {
    back = { pathname: "/lists/" + state.listId };
    backLabel = "Back to the list";
  } else if (Number.isInteger(state?.storeId) && state.storeId > 0) {
    back = { pathname: "/stores/" + state.storeId, search: typeof state.storeSearch === "string" ? state.storeSearch : "" };
    backLabel = "Back to the store";
  }

  return (
    <section className="product-price-comparison">
      <Link className="back-link" to={back}>{backLabel}</Link>
      <PriceResults key={productId} productId={productId} search={search} listId={state?.listId} />
    </section>
  );
}
