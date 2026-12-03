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
      <label htmlFor={fromId}>From</label>
      <input
        id={fromId}
        type="date"
        value={draft.from}
        onChange={(event) => setDraft({ ...draft, from: event.target.value })}
      />
      <label htmlFor={toId}>To</label>
      <input
        id={toId}
        type="date"
        value={draft.to}
        onChange={(event) => setDraft({ ...draft, to: event.target.value })}
      />
      <button type="submit">Apply</button>
      <button type="button" onClick={handleClear}>All dates</button>
    </form>
  );
}

function CurrentPriceTable({ products }) {
  const captionId = useId();

  return (
    <div className="report-table-scroll" role="region" aria-labelledby={captionId} tabIndex={0}>
      <table>
        <caption id={captionId}>Current prices across stores</caption>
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

function ReportContent({ path, range }) {
  const { status, data, error } = useApiData(path);

  if (status === "loading") {
    return <p>Loading reports…</p>;
  }
  if (status === "error") {
    return (
      <LoadError error={error} messages={ACCESS_MESSAGES} fallback="Could not load reports." />
    );
  }

  const rangeText = range.from || range.to
    ? `${range.from || "the first observation"} to ${range.to || "today"}`
    : "all dates";

  return (
    <>
      <dl className="report-totals">
        {TOTAL_LABELS.map(([key, label]) => (
          <div key={key}>
            <dt>{label}</dt>
            <dd>{data.totals[key]}</dd>
          </div>
        ))}
      </dl>

      <BarChart
        title={`Price observations recorded per month (${rangeText})`}
        unit={["observation", "observations"]}
        rows={data.observations_by_month.map((row) => ({
          label: formatMonth(row.month),
          value: row.observation_count,
        }))}
      />
      <BarChart
        title="Products per category"
        unit={["product", "products"]}
        rows={data.products_by_category.map((row) => ({
          label: row.category,
          value: row.product_count,
        }))}
      />
      <BarChart
        title="Stores per retailer"
        unit={["store", "stores"]}
        rows={data.stores_by_retailer.map((row) => ({
          label: row.retailer_name,
          value: row.store_count,
        }))}
      />
      <CurrentPriceTable products={data.current_prices} />
    </>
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

  const query = searchParams.toString();
  const path = query ? `/api/admin/reports?${query}` : "/api/admin/reports";

  return (
    <section className="admin-reports">
      <h2 tabIndex={-1}>Reports and statistics</h2>
      <DateRangeForm
        key={`${range.from}|${range.to}`}
        from={range.from}
        to={range.to}
        onApply={applyRange}
      />
      <ReportContent key={path} path={path} range={range} />
    </section>
  );
}
