import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import useApiData from "../../api/useApiData.js";
import LoadError from "../../components/LoadError.jsx";
import Notice from "../../components/Notice.jsx";
import ProductTable from "./ProductTable.jsx";
import useAdminActionNotice from "./useAdminActionNotice.js";
import "./AdminManagement.css";

const fields = [
  { name: "name", label: "Name", required: true },
  { name: "brand", label: "Brand (optional)" },
  { name: "variant", label: "Variant (optional)" },
  { name: "package_size", label: "Package size", required: true, inputMode: "decimal" },
  { name: "unit", label: "Unit", required: true },
  { name: "category", label: "Category", required: true },
];

function ProductList({ catalog, onEdit, saving, search, category, onSearch, onCategory }) {
  const searchField = useRef(null);
  const { status, data, refreshError } = catalog;
  const products = data?.products ?? [];
  const categories = [...new Set(products.map((product) => product.category))].sort((a, b) => a.localeCompare(b));
  const term = search.trim().toLowerCase();
  const matches = products.filter((product) => (!category || product.category === category)
    && (!term || [product.name, product.brand, product.variant, String(product.product_id)].some((value) => value?.toLowerCase().includes(term))));

  return (
    <section className="admin-section">
      <h2 id="admin-product-list">Full product list</h2>
      <search className="filter-bar">
        <div className="filter-field filter-search">
          <label htmlFor="inventory-product-search">Search inventory</label>
          <input id="inventory-product-search" ref={searchField} type="search" value={search} onChange={(event) => onSearch(event.target.value)} />
        </div>
        <div className="filter-field">
          <label htmlFor="inventory-product-category">Categories</label>
          <select id="inventory-product-category" value={category} onChange={(event) => onCategory(event.target.value)}>
            <option value="">All categories</option>
            {category && !categories.includes(category) && <option>{category}</option>}
            {categories.map((value) => <option key={value}>{value}</option>)}
          </select>
        </div>
        {(search || category) && (
          <button type="button" onClick={() => { onSearch(""); onCategory(""); searchField.current?.focus(); }}>Clear filters</button>
        )}
      </search>
      {status === "loading" && <p>Loading products…</p>}
      {status === "error" && <LoadError fallback="Could not load the product list." />}
      {refreshError && <LoadError fallback="The product list could not be refreshed. Reload the page for the latest inventory." />}
      {status === "ready" && (matches.length > 0
        ? <ProductTable products={matches} labelledBy="admin-product-list" onEdit={onEdit} saving={saving} />
        : <p role="status">{products.length ? "No products match these filters." : "No products are in the catalog yet."}</p>)}
    </section>
  );
}

export default function AdminProducts() {
  const { notice, report, reportInvalid, revision, save, saving } = useAdminActionNotice("products");
  const [editing, setEditing] = useState(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const { reload, ...catalog } = useApiData("/api/products");
  const loadedRevision = useRef(revision);
  const suggestions = Object.fromEntries(["brand", "category", "unit"].map((field) => [
    field, [...new Set((catalog.data?.products ?? []).map((item) => item[field]).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
  ]));
  const [params, setParams] = useSearchParams();
  const addTrigger = useRef(null);
  const editTrigger = useRef(null);
  const nameField = useRef(null);
  const adding = params.get("form") === "add";
  const editorOpen = adding || Boolean(editing) || saving;

  useEffect(() => {
    document.title = "OpenGrocery | Product management";
  }, []);

  useEffect(() => {
    if (editing || adding) nameField.current?.focus();
  }, [editing, adding]);

  useEffect(() => {
    if (revision === loadedRevision.current) return;
    loadedRevision.current = revision;
    void reload();
  }, [reload, revision]);

  function openEdit(product, button) {
    editTrigger.current = button;
    if (adding) setParams({});
    setEditing(product);
  }

  function finishEditing() {
    setEditing(null);
    setParams({});
    const invoker = editTrigger.current;
    editTrigger.current = null;
    requestAnimationFrame(() => (invoker?.isConnected ? invoker : addTrigger.current)?.focus());
  }

  async function saveProduct(event) {
    event.preventDefault();
    if (saving) return;

    const form = event.currentTarget;
    const body = Object.fromEntries(new FormData(form));

    if (editing) {
      for (const [field, value] of Object.entries(body)) {
        if (value === (editing[field] ?? "")) delete body[field];
      }
      if (Object.keys(body).length === 0) {
        report("success", "No changes to save.");
        return;
      }
    }

    const url = editing ? `/api/admin/products/${editing.product_id}` : "/api/admin/products";
    const saved = await save(url, { method: editing ? "PATCH" : "POST", body },
      (product) => editing ? `Updated ${product.name}.` : `Added ${product.name}.`);
    if (saved && form.isConnected) {
      if (editing) finishEditing();
      else form.reset();
    }
  }

  return (
    <section className="admin-management">
      <header className="admin-page-heading">
        <h1 tabIndex={-1}>Product management</h1>
        <button className="button-primary" type="button" ref={addTrigger}
          onClick={() => { setEditing(null); setParams({ form: "add" }); }} disabled={saving}>
          New product
        </button>
      </header>
      <Notice notice={notice} />
      {editorOpen && <section className="admin-panel">
        <h2 id="product-form-heading">{editing ? "Edit product" : "Add product"}</h2>
        {editing && <p className="page-intro">{editing.name} · {editing.package_size} {editing.unit}</p>}
        <form key={editing?.product_id} method="post" className="admin-form" aria-labelledby="product-form-heading" onSubmit={saveProduct} onInvalid={reportInvalid}>
          <fieldset disabled={saving} className="admin-fields">
            <legend className="visually-hidden">Product details</legend>
            {fields.map(({ name, label, required, inputMode }) => (
              <div key={name} className="admin-field">
                <label htmlFor={`admin-product-${name}`}>
                  {label}{required && <> <span aria-hidden="true">*</span></>}
                </label>
                <input
                  ref={name === "name" ? nameField : undefined}
                  id={`admin-product-${name}`}
                  name={name}
                  required={required}
                  inputMode={inputMode}
                  list={suggestions[name]?.length ? "product-suggestions-" + name : undefined}
                  defaultValue={editing?.[name] ?? ""}
                />
                {suggestions[name]?.length > 0 && (
                  <datalist id={"product-suggestions-" + name}>
                    {suggestions[name].map((value) => <option key={value} value={value} />)}
                  </datalist>
                )}
              </div>
            ))}
          </fieldset>
          <div className="admin-form-actions">
            <button className="account-button account-primary" type="submit" disabled={saving}>
              {saving ? "Saving…" : editing ? "Save changes" : "Add product"}
            </button>
            <button type="button" onClick={finishEditing} disabled={saving}>Cancel</button>
          </div>
        </form>
      </section>}
      <ProductList catalog={catalog} saving={saving} onEdit={openEdit} search={search} category={category}
        onSearch={setSearch} onCategory={setCategory} />
    </section>
  );
}
