import { useEffect } from "react";
import { Link, useOutletContext } from "react-router";
import useApiData from "../../api/useApiData.js";
import LoadError from "../../components/LoadError.jsx";
import Notice from "../../components/Notice.jsx";
import { useAuth } from "../auth/useAuth.js";
import "./AdminManagement.css";

export default function AdminHome() {
  const { user } = useAuth();
  const { homeNotice } = useOutletContext();
  const { status, data, reload } = useApiData("/api/admin/reports");

  useEffect(() => { document.title = "OpenGrocery | Administrator home"; }, []);

  return (
    <section className="admin-overview">
      <h1 tabIndex={-1}>Welcome, {user.name}</h1>
      <Notice notice={homeNotice} />
      <div className="admin-quick-actions">
        <Link className="button button-primary" to="/admin/prices">Record price</Link>
        <Link className="button" to="/admin/products?form=add">Add product</Link>
        <Link className="button" to="/admin/stores?form=add">Add store</Link>
      </div>
      <h2>Inventory and observations</h2>
      {status === "loading" && <p role="status">Loading workspace summary…</p>}
      {status === "error" && (
        <div className="retry-state">
          <LoadError fallback="Could not load the workspace summary." />
          <button type="button" onClick={reload}>Try again</button>
        </div>
      )}
      {status === "ready" && (
        <dl className="admin-summary">
          <div><dt>Products</dt><dd>{data.totals.products}</dd></div>
          <div><dt>Store branches</dt><dd>{data.totals.stores}</dd></div>
          <div><dt>Price observations</dt><dd>{data.totals.price_records}</dd></div>
          <div><dt>Products without prices</dt><dd>{data.current_prices.filter(({ stores_with_price }) => stores_with_price === 0).length}</dd></div>
        </dl>
      )}
      <div className="admin-quick-actions">
        <Link className="back-link" to="/admin/reports">View administrator reports</Link>
        <Link className="back-link" to="/admin/products">Manage products</Link>
        <Link className="back-link" to="/admin/stores">Manage stores</Link>
      </div>
    </section>
  );
}

