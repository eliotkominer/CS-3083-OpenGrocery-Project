import { useEffect, useId } from "react";
import { Link, useLocation, useParams } from "react-router";
import useApiData from "../../api/useApiData.js";
import LoadError from "../../components/LoadError.jsx";
import formatQuantity from "../lists/formatQuantity.js";
import { storeAddress, storeCoordinates, storeLoadMessages, storeName } from "./storeText.js";
import "./Stores.css";

function StorePrices({ prices, storeId, search }) {
  const captionId = useId();

  return (
    <>
    <div className="store-table-scroll wide-view" role="region" aria-labelledby={captionId} tabIndex={0}>
      <table>
        <caption id={captionId}>Latest prices at this store</caption>
        <thead>
          <tr>
            <th scope="col">Product</th>
            <th scope="col">Brand</th>
            <th scope="col">Variant</th>
            <th scope="col">Package</th>
            <th scope="col">Category</th>
            <th scope="col">Price</th>
            <th scope="col">Observed</th>
          </tr>
        </thead>
        <tbody>
          {prices.map((price) => (
            <tr key={price.product_id}>
              <th scope="row">
                <Link to={"/stores/" + storeId + "/products/" + price.product_id} state={{ from: "store", storeId, search }}>{price.name}</Link>
              </th>
              <td>{price.brand ?? "—"}</td>
              <td>{price.variant ?? "—"}</td>
              <td>{Number(price.package_size)} {price.unit}</td>
              <td>{price.category}</td>
              <td>${price.price}</td>
              <td><time dateTime={price.observed_at}>{price.observed_at.split("T")[0]}</time></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    <div className="narrow-view">
      <h2>Latest prices at this store</h2>
      <ul className="record-list" role="list">
        {prices.map((price) => (
          <li key={price.product_id}>
            <div className="record-heading">
              <Link to={"/stores/" + storeId + "/products/" + price.product_id} state={{ from: "store", storeId, search }}>{price.name}</Link>
              <span className="amount">${price.price}</span>
            </div>
            <p>{[price.brand, price.variant, `${formatQuantity(price.package_size)} ${price.unit}`].filter(Boolean).join(" · ")}</p>
            <p className="record-meta">Observed <time dateTime={price.observed_at}>{price.observed_at.split("T")[0]}</time></p>
          </li>
        ))}
      </ul>
    </div>
    </>
  );
}

function StoreInfo({ storeId, search }) {
  const { status, data, error, reload } = useApiData(`/api/stores/${encodeURIComponent(storeId)}`);
  const title = data ? storeName(data.store) : null;

  useEffect(() => {
    document.title = title ? `OpenGrocery | ${title}` : "OpenGrocery | Store";
  }, [title]);

  if (status === "loading") return <p>Loading store…</p>;
  if (status === "error") {
    return (
      <>
        <h1 tabIndex={-1}>Store</h1>
        <LoadError error={error} messages={storeLoadMessages(error)} fallback="Could not load the store." />
        {![400, 404].includes(error?.status) && <button type="button" onClick={reload}>Try again</button>}
      </>
    );
  }

  const { store, prices } = data;

  return (
    <>
      <h1 tabIndex={-1}>{storeName(store)}</h1>
      <dl className="store-facts">
        <div><dt>Address</dt><dd>{storeAddress(store)}</dd></div>
        <div><dt>Store ID</dt><dd>{store.store_id}</dd></div>
        {storeCoordinates(store) && (
          <div><dt>Coordinates</dt><dd>{storeCoordinates(store)}</dd></div>
        )}
      </dl>
      {prices.length === 0
        ? <p>No prices have been recorded at this store yet.</p>
        : <StorePrices prices={prices} storeId={store.store_id} search={search} />}
    </>
  );
}

export default function StoreDetail() {
  const { storeId } = useParams();
  const { search } = useLocation();

  return (
    <section className="stores-page store-details">
      <Link className="back-link" to={{ pathname: "/stores", search }}>Back to stores</Link>
      <StoreInfo key={storeId} storeId={storeId} search={search} />
    </section>
  );
}
