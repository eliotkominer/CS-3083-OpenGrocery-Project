import { useEffect, useId } from "react";
import { Link, useParams } from "react-router";
import useApiData from "../../api/useApiData.js";
import LoadError from "../../components/LoadError.jsx";
import { STORE_LOAD_MESSAGES, storeAddress, storeName } from "./storeText.js";
import "./Stores.css";

function PriceTable({ prices }) {
  const captionId = useId();

  return (
    <div className="store-table-scroll" role="region" aria-labelledby={captionId} tabIndex={0}>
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
                <Link to={`/products/${price.product_id}`}>{price.name}</Link>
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
  );
}

function StoreInfo({ storeId }) {
  const { status, data, error } = useApiData(`/api/stores/${encodeURIComponent(storeId)}`);
  const title = data ? storeName(data.store) : null;

  useEffect(() => {
    document.title = title ? `OpenGrocery | ${title}` : "OpenGrocery | Store";
  }, [title]);

  if (status === "loading") return <p>Loading store…</p>;
  if (status === "error") {
    return (
      <>
        <h2 tabIndex={-1}>Store</h2>
        <LoadError
          error={error}
          messages={{ ...STORE_LOAD_MESSAGES, 400: "That is not a valid store ID." }}
          fallback="Could not load the store."
        />
      </>
    );
  }

  const { store, prices } = data;

  return (
    <>
      <h2 tabIndex={-1}>{storeName(store)}</h2>
      <dl className="store-facts">
        <div><dt>Address</dt><dd>{storeAddress(store)}</dd></div>
        <div><dt>Store ID</dt><dd>{store.store_id}</dd></div>
        {store.latitude !== null && (
          <div><dt>Coordinates</dt><dd>{Number(store.latitude)}, {Number(store.longitude)}</dd></div>
        )}
      </dl>
      {prices.length === 0
        ? <p>No prices have been recorded at this store yet.</p>
        : <PriceTable prices={prices} />}
    </>
  );
}

export default function StoreDetail() {
  const { storeId } = useParams();

  return (
    <section className="stores-page">
      <Link to="/stores">Back to stores</Link>
      <StoreInfo key={storeId} storeId={storeId} />
    </section>
  );
}
