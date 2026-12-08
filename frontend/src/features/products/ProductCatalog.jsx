import { useEffect, useId, useRef } from "react";
import { Link, useLocation, useSearchParams } from "react-router";
import useApiData from "../../api/useApiData.js";
import LoadError from "../../components/LoadError.jsx";
import formatQuantity from "../lists/formatQuantity.js";
import "./ProductCatalog.css";

function CatalogFilter({ label, value, options, onChange }) {
  const id = useId();
  return (
    <div className="filter-field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">All {label === "Category" ? "categories" : "brands"}</option>
        {value && !options.includes(value) && <option value={value}>{value}</option>}
        {options.map((option) => <option key={option}>{option}</option>)}
      </select>
    </div>
  );
}

function valuesOf(products, field) {
  return [...new Set(products.map((product) => product[field]).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

function ProductCard({ product, search }) {
  const details = [product.brand, product.variant].filter(Boolean).join(" · ");
  return (
    <li className="catalog-card">
      <p className="catalog-category">{product.category}</p>
      <h2>{product.name}</h2>
      {details && <p className="catalog-details">{details}</p>}
      <p className="catalog-package">{formatQuantity(product.package_size)} {product.unit}</p>
      <Link className="button" to={{ pathname: "/products/" + product.product_id, search }}
        aria-label={"Compare Prices for " + product.name}>
        Compare prices
      </Link>
    </li>
  );
}

export default function ProductCatalog() {
  const [params, setParams] = useSearchParams();
  const { search } = useLocation();
  const searchId = useId();
  const searchField = useRef(null);
  const term = params.get("search") ?? "";
  const category = params.get("category") ?? "";
  const brand = params.get("brand") ?? "";
  const query = term.trim();
  // UC02: the search text goes to the server's parameterized catalog query.
  // The full catalog supplies the category and brand choices, which then
  // narrow the server's results.
  const { data: catalog } = useApiData("/api/products");
  const allProducts = catalog?.products ?? [];
  const resultsPath = query ? `/api/products?${new URLSearchParams({ search: query })}` : "/api/products";

  useEffect(() => {
    document.title = "OpenGrocery | Products";
  }, []);

  function update(key, value) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value) next.set(key, value);
      else next.delete(key);
      return next;
    }, { replace: key === "search" });
  }

  const filtering = Boolean(query || category || brand);

  return (
    <section className="product-catalog">
      <h1 tabIndex={-1}>Products</h1>
      <p className="page-intro">Find a package and compare its latest recorded prices by store.</p>
      <search className="filter-bar catalog-filters">
        <div className="filter-field filter-search">
          <label htmlFor={searchId}>Search products</label>
          <input id={searchId} ref={searchField} name="search" type="search" value={term}
            placeholder="Try bananas or whole milk" onChange={(event) => update("search", event.target.value)}
            autoCorrect="off" autoCapitalize="none" spellCheck={false} />
        </div>
        <CatalogFilter label="Category" value={category} options={valuesOf(allProducts, "category")} onChange={(v) => update("category", v)} />
        <CatalogFilter label="Brand" value={brand} options={valuesOf(allProducts, "brand")} onChange={(v) => update("brand", v)} />
        {filtering && (
          <button type="button" onClick={() => { setParams({}); searchField.current?.focus(); }}>Clear filters</button>
        )}
      </search>
      {/* Keyed by the request, so a new search shows "Loading" rather than the
          previous query's results until its own response arrives. */}
      <CatalogResults key={resultsPath} path={resultsPath} category={category} brand={brand}
        filtering={filtering} search={search} />
    </section>
  );
}

function CatalogResults({ path, category, brand, filtering, search }) {
  const { status, data, reload, error } = useApiData(path);
  const matches = (data?.products ?? []).filter((product) =>
    (!category || product.category === category) && (!brand || product.brand === brand),
  );

  return (
    <>
      {status === "loading" && <p role="status">Loading products…</p>}
      {status === "error" && (
        <div className="retry-state">
          <LoadError error={error} fallback="Could not load products." />
          <button type="button" onClick={reload}>Try again</button>
        </div>
      )}
      {status === "ready" && (
        <>
          <p className="results-count" role="status">
            {matches.length === 0
              ? filtering ? "No matching products." : "No products available."
              : matches.length + (matches.length === 1 ? " product" : " products")}
          </p>
          {matches.length > 0 && (
            <ul className="catalog-grid" role="list">
              {matches.map((product) => <ProductCard key={product.product_id} product={product} search={search} />)}
            </ul>
          )}
        </>
      )}
    </>
  );
}
