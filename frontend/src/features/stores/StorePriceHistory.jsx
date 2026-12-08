import { useEffect } from "react";
import { Link, useLocation, useParams } from "react-router";
import useApiData from "../../api/useApiData.js";
import LoadError from "../../components/LoadError.jsx";
import formatQuantity from "../lists/formatQuantity.js";
import { filterQuery, readFilters } from "./filterParams.js";
import { storeAddress, storeName } from "./storeText.js";
import "./StorePriceHistory.css";

function relevantQuery(search, names) {
  const input = new URLSearchParams(typeof search === "string" ? search : "");
  const output = new URLSearchParams();
  for (const name of names) {
    const value = input.get(name);
    if (value) output.set(name, value);
  }
  return output.toString();
}

function navigationFor(storeId, productId, origin) {
  const comparePath = "/products/" + encodeURIComponent(productId);
  const storePath = "/stores/" + encodeURIComponent(storeId);
  const fromComparison = origin?.from === "comparison" && String(origin.productId) === productId;
  const fromStore = origin?.from === "store" && String(origin.storeId) === storeId;
  const compare = {
    pathname: comparePath,
    search: fromComparison ? relevantQuery(origin.search, ["search", "category", "brand"]) : "",
  };
  const compareState = fromComparison && Number.isInteger(origin.listId) && origin.listId > 0
    ? { listId: origin.listId }
    : undefined;
  const storeSearch = fromStore
    ? filterQuery(readFilters(new URLSearchParams(typeof origin.search === "string" ? origin.search : ""))).toString()
    : "";
  return {
    compare,
    compareState,
    back: fromComparison ? compare : { pathname: storePath, search: storeSearch },
    backState: fromComparison ? compareState : undefined,
    backLabel: fromComparison ? "Back to price comparison" : "Back to the store",
  };
}

function observationTime(value) {
  // Date.parse places database wall-clock timestamps on a numeric axis. The displayed value stays database-local.
  return Date.parse(value + "Z");
}

function coordinate(value, start, end) {
  return start === end ? "50%" : (100 * (value - start) / (end - start)) + "%";
}

function HistoryChart({ observations, stats, latest }) {
  const first = observations[0].observed_at;
  const last = observations.at(-1).observed_at;
  const start = observationTime(first);
  const end = observationTime(last);
  const low = Number(stats.lowest);
  const high = Number(stats.highest);
  const firstDay = first.split("T")[0];
  const lastDay = last.split("T")[0];
  const shortTime = (value) => value.replace("T", " ").slice(0, 16);

  return (
    <figure className="history-panel history-chart">
      <figcaption>Recorded prices over time</figcaption>
      <div className="history-axis" aria-hidden="true">
        <div className={low === high ? "history-axis-labels is-flat" : "history-axis-labels"}>
          <span>${stats.highest}</span>
          {low !== high && <span>${stats.lowest}</span>}
        </div>
        <div className="history-plot">
          {observations.map((item) => (
            <span key={item.price_record_id}
              className={item.price_record_id === latest.price_record_id ? "history-point is-latest" : "history-point"}
              style={{ "--at": coordinate(observationTime(item.observed_at), start, end), "--price": coordinate(Number(item.price), low, high) }}
              title={"$" + item.price + " · " + item.observed_at.replace("T", " ")} />
          ))}
        </div>
        <div className="history-date-labels">
          <span>{firstDay === lastDay && first !== last ? shortTime(first) : firstDay}</span>
          {first !== last && <span>{firstDay === lastDay ? shortTime(last) : lastDay}</span>}
        </div>
      </div>
      <p className="record-meta">Each point is a recorded price. Observation times use the database’s local time.</p>
    </figure>
  );
}

function ExactHistory({ observations, latest }) {
  return (
    <section className="history-panel">
      <h2>Price observations</h2>
      <table className="history-table" aria-label="Price observations">
        <thead><tr><th scope="col">Observed</th><th scope="col">Recorded price</th></tr></thead>
        <tbody>
          {observations.map((item) => (
            <tr key={item.price_record_id}>
              <th scope="row">
                <time dateTime={item.observed_at}>{item.observed_at.replace("T", " ")}</time>
                <small className="record-meta">Record #{item.price_record_id}</small>
              </th>
              <td>
                <span className="amount">${item.price}</span>
                {item.price_record_id === latest.price_record_id && <small className="record-meta">Latest observation</small>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function HistoryContent({ storeId, productId, nav }) {
  const { status, data, error, reload } = useApiData("/api/stores/" + encodeURIComponent(storeId) + "/products/" + encodeURIComponent(productId));
  const title = data?.product.name;

  useEffect(() => {
    document.title = title ? "OpenGrocery | " + title + " — Store Price History" : "OpenGrocery | Store Price History";
  }, [title]);

  if (status === "loading") return <><h1 tabIndex={-1}>Store price history</h1><p role="status">Loading price history…</p></>;
  if (status === "error") return (
    <>
      <h1 tabIndex={-1}>Store price history</h1>
      <LoadError error={error} messages={{ 400: error?.message, 404: error?.message }} fallback="Could not load price history." />
      {![400, 404].includes(error?.status) && <button type="button" onClick={reload}>Try again</button>}
    </>
  );

  const { product, store, latest, observations, stats } = data;
  return (
    <>
      <h1 tabIndex={-1}>{product.name}</h1>
      <p className="page-intro">{[product.brand, product.variant, formatQuantity(product.package_size) + " " + product.unit].filter(Boolean).join(" · ")}</p>
      <div className="history-identity">
        <h2>{storeName(store)}</h2>
        <p>{storeAddress(store)}</p>
      </div>
      <div className="history-overview">
        <div>
          <p className="record-meta">Latest recorded price</p>
          {latest
            ? <><p className="history-amount amount">${latest.price}</p><p>Observed <time dateTime={latest.observed_at}>{latest.observed_at.replace("T", " ")}</time></p></>
            : <p>No recorded prices for this package at this store.</p>}
        </div>
        <Link className="button button-primary" to={nav.compare} state={nav.compareState}>Compare across all stores</Link>
      </div>
      {latest && (
        <>
          <dl className="history-stats">
            <div><dt>Observations</dt><dd>{stats.count}</dd></div>
            <div><dt>Lowest recorded</dt><dd>${stats.lowest}</dd></div>
            <div><dt>Highest recorded</dt><dd>${stats.highest}</dd></div>
          </dl>
          <HistoryChart observations={observations} stats={stats} latest={latest} />
          <ExactHistory observations={observations} latest={latest} />
        </>
      )}
    </>
  );
}

export default function StorePriceHistory() {
  const { storeId, productId } = useParams();
  const { state } = useLocation();
  const nav = navigationFor(storeId, productId, state);
  return (
    <section className="price-history">
      <Link className="back-link" to={nav.back} state={nav.backState}>{nav.backLabel}</Link>
      <HistoryContent key={storeId + "/" + productId} storeId={storeId} productId={productId} nav={nav} />
    </section>
  );
}

