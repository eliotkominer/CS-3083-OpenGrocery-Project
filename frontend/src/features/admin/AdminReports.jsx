import { useEffect, useId, useState } from "react";
import { useSearchParams } from "react-router";
import useApiData from "../../api/useApiData.js";
import LoadError from "../../components/LoadError.jsx";
import BarChart from "./BarChart.jsx";
import "./AdminReports.css";

const ACCESS_MESSAGES = {
  400: "Check the date range: use valid dates, with the start on or before the end.",
  401: "Please log in as an administrator to view reports.",
  403: "Reports are available to administrator accounts only.",
};

const TOTAL_LABELS = [
  ["retailers", "Retailers"],
  ["stores", "Stores"],
  ["products", "Products"],
  ["customers", "Customers"],
  ["shopping_lists", "Shopping lists"],
  ["price_records", "Price observations"],
];

function formatMonth(month) {
  const [year, monthNumber] = month.split("-").map(Number);
  return new Date(Date.UTC(year, monthNumber - 1, 1)).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

function DateRangeForm({ from, to, onApply }) {
  const fromId = useId();
  const toId = useId();
  const [draft, setDraft] = useState({ from, to });
  const [applied, setApplied] = useState({ from, to });
  if (applied.from !== from || applied.to !== to) {
    setApplied({ from, to });
    setDraft({ from, to });
  }

  function handleSubmit(event) {
    event.preventDefault();
    onApply(draft);
  }

  function handleClear() {
    setDraft({ from: "", to: "" });
    onApply({ from: "", to: "" });
  }

  return (
    <form className="report-range" onSubmit={handleSubmit}>
      <div className="report-range-field">
      <label htmlFor={fromId}>From</label>
      <input
        id={fromId}
        type="date"
        value={draft.from}
        onChange={(event) => setDraft({ ...draft, from: event.target.value })}
      />
      </div>
      <div className="report-range-field">
      <label htmlFor={toId}>To</label>
      <input
        id={toId}
        type="date"
        value={draft.to}
        onChange={(event) => setDraft({ ...draft, to: event.target.value })}
      />
      </div>
      <button type="submit">Apply</button>
      <button type="button" onClick={handleClear}>All dates</button>
    </form>
  );
}

function CurrentPriceTable({ products }) {
  const captionId = useId();

  return (
    <div className="report-table-scroll wide-view" role="region" aria-labelledby={captionId} tabIndex={0}>
      <table>
        <caption id={captionId} className="visually-hidden">Latest observations by product</caption>
        <thead>
          <tr>
            <th scope="col">Product</th>
            <th scope="col">Package</th>
            <th scope="col">Stores with a price</th>
            <th scope="col">Average</th>
            <th scope="col">Lowest</th>
            <th scope="col">Highest</th>
          </tr>
        </thead>
        <tbody>
          {products.map((product) => (
            <tr key={product.product_id}>
              <th scope="row">
                {product.name}
                {[product.brand, product.variant].filter(Boolean).map((detail) => (
                  <span key={detail} className="product-brand"> · {detail}</span>
                ))}
              </th>
              <td>{Number(product.package_size)} {product.unit}</td>
              <td>{product.stores_with_price}</td>
              {product.stores_with_price === 0
                ? <td colSpan={3}>No recorded price</td>
                : (
                  <>
                    <td>${product.average_price}</td>
                    <td>${product.lowest_price}</td>
                    <td>${product.highest_price}</td>
                  </>
                )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PeriodChart({ report, range }) {
  const { status, data, error, reload } = report;
  const rangeText = range.from || range.to
    ? [range.from && ("From " + range.from), range.to && ("Through " + range.to)].filter(Boolean).join(" · ")
    : "All dates";

  if (status === "loading") return <p role="status">Loading observation counts…</p>;
  if (status === "error") return (
    <div className="retry-state">
      <LoadError error={error} messages={ACCESS_MESSAGES} fallback="Could not load observation counts." />
      {error?.status !== 400 && <button type="button" onClick={reload}>Try again</button>}
    </div>
  );

  return <BarChart
    title={"Monthly observations · " + rangeText}
    unit={["observation", "observations"]}
    rows={data.observations_by_month.map((row) => ({ label: formatMonth(row.month), value: row.observation_count }))}
  />;
}

function FilteredChart({ path, range }) {
  const report = useApiData(path);
  return <PeriodChart report={report} range={range} />;
}

function ReportTotals({ report }) {
  if (report.status === "loading") return <p role="status">Loading reports…</p>;
  if (report.status === "error") return (
    <div className="retry-state">
      <LoadError error={report.error} messages={ACCESS_MESSAGES} fallback="Could not load reports." />
      <button type="button" onClick={report.reload}>Try again</button>
    </div>
  );
  return (
    <dl className="report-totals">
      {TOTAL_LABELS.map(([key, label]) => (
        <div key={key}>
          <dt>{label}</dt>
          <dd>{report.data.totals[key]}</dd>
        </div>
      ))}
    </dl>
  );
}

function CurrentPriceCards({ products }) {
  return (
    <section className="narrow-view">
      <ul className="record-list" role="list">
        {products.map((product) => (
          <li key={product.product_id}>
            <h3>{product.name}</h3>
            <p className="record-meta">
              {[product.brand, product.variant, Number(product.package_size) + " " + product.unit].filter(Boolean).join(" · ")}
            </p>
            {product.stores_with_price ? (
              <p className="report-price-values">
                <span>{product.stores_with_price} {product.stores_with_price === 1 ? "store" : "stores"}</span>
                <span>Average <strong>${product.average_price}</strong></span>
                <span>Lowest <strong>${product.lowest_price}</strong></span>
                <span>Highest <strong>${product.highest_price}</strong></span>
              </p>
            ) : <p>No recorded price</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}


export default function AdminReports() {
  const [searchParams, setSearchParams] = useSearchParams();
  const range = {
    from: searchParams.get("from") ?? "",
    to: searchParams.get("to") ?? "",
  };

  useEffect(() => {
    document.title = "OpenGrocery | Reports";
  }, []);

  function applyRange(next) {
    const params = new URLSearchParams();
    if (next.from) params.set("from", next.from);
    if (next.to) params.set("to", next.to);
    setSearchParams(params);
  }

  const report = useApiData("/api/admin/reports");
  const query = searchParams.toString();

  return (
    <section className="admin-reports">
      <h1 tabIndex={-1}>Reports and statistics</h1>
      <ReportTotals report={report} />
      <section className="report-panel">
        <h2>Observation activity</h2>
        <p className="page-intro">Dates filter the monthly observation counts.</p>
        <DateRangeForm from={range.from} to={range.to} onApply={applyRange} />
        {query
          ? <FilteredChart key={query} path={"/api/admin/reports?" + query} range={range} />
          : <PeriodChart report={report} range={range} />}
      </section>
      {report.status === "ready" && (
        <>
          <div className="report-breakdowns">
            <BarChart title="Products per category" unit={["product", "products"]}
              rows={report.data.products_by_category.map((row) => ({ label: row.category, value: row.product_count }))} />
            <BarChart title="Stores per retailer" unit={["store", "stores"]}
              rows={report.data.stores_by_retailer.map((row) => ({ label: row.retailer_name, value: row.store_count }))} />
          </div>
          <section className="report-current">
            <h2>Current prices across stores</h2>
            <CurrentPriceTable products={report.data.current_prices} />
            <CurrentPriceCards products={report.data.current_prices} />
          </section>
        </>
      )}
    </section>
  );
}
