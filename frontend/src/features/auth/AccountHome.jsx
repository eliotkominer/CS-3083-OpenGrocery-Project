import { useEffect } from "react";
import { Link, useNavigate } from "react-router";
import Notice from "../../components/Notice.jsx";
import useCustomerActions from "../lists/useCustomerActions.js";
import useApiData from "../../api/useApiData.js";
import LoadError from "../../components/LoadError.jsx";
import { useAuth } from "./useAuth.js";

function CustomerHome({ name }) {
  const { status, data, reload } = useApiData("/api/lists");
  const navigate = useNavigate();
  const { lastError } = useCustomerActions();

  function searchProducts(event) {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get("search").trim();
    navigate(value ? "/products?" + new URLSearchParams({ search: value }) : "/products");
  }

  return (
    <section className="customer-home">
      <h1 tabIndex={-1}>Welcome, {name}</h1>
      <Notice notice={lastError} />
      <form className="filter-bar customer-search" onSubmit={searchProducts}>
        <div className="filter-field filter-search">
          <label htmlFor="home-product-search">Search products</label>
          <input id="home-product-search" type="search" name="search" placeholder="Search by product or brand" />
        </div>
        <button className="button-primary" type="submit">Search</button>
      </form>
      <div className="customer-shortcuts">
        <Link className="button" to="/products">Browse and compare products</Link>
        <Link className="button" to="/stores">Look up stores</Link>
      </div>
      <section className="recent-lists">
        <div className="section-heading">
          <h2>Recent shopping lists</h2>
          <Link className="button button-primary" to="/lists?create=1">Create list</Link>
        </div>
        {status === "loading" && <p role="status">Loading shopping lists…</p>}
        {status === "error" && (
          <div className="retry-state">
            <LoadError fallback="Could not load shopping lists." />
            <button type="button" onClick={reload}>Try again</button>
          </div>
        )}
        {status === "ready" && (data.lists.length ? (
          <ul className="record-list" role="list">
            {data.lists.slice(0, 3).map((list) => (
              <li key={list.list_id} className="record-heading">
                <Link to={"/lists/" + list.list_id}>{list.name}</Link>
                <span className="record-meta">{list.distinct_products} {list.distinct_products === 1 ? "product" : "products"}</span>
              </li>
            ))}
          </ul>
        ) : <p className="page-intro">Create a list to compare the total at each store.</p>)}
        <Link className="back-link" to="/lists">Manage shopping lists</Link>
      </section>
    </section>
  );
}


export default function AccountHome() {
  const { user } = useAuth();
  useEffect(() => { document.title = "OpenGrocery | Customer home"; }, []);
  return <CustomerHome name={user.name} />;
}
