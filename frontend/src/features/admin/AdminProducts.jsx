import { useEffect, useRef, useState } from "react";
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

function ProductList({ onEdit, saving }) {
  const { status, data } = useApiData("/api/products");

  return (
    <section className="admin-section">
      <h3 id="admin-product-list">Full product list</h3>
      {status === "loading" && <p>Loading products…</p>}
      {status === "error" && <LoadError fallback="Could not load the product list." />}
      {status === "ready" && (data.products.length > 0
        ? <ProductTable products={data.products} labelledBy="admin-product-list" onEdit={onEdit} saving={saving} />
        : <p>No products are in the catalog yet.</p>)}
    </section>
  );
}

export default function AdminProducts() {
  const { notice, report, reportInvalid, revision, save, saving } = useAdminActionNotice("products");
  const [editing, setEditing] = useState(null);
  const nameField = useRef(null);
  const formHeading = useRef(null);

  useEffect(() => {
    document.title = "OpenGrocery | Product management";
  }, []);

  useEffect(() => {
    if (editing) nameField.current?.focus();
  }, [editing]);

  function finishEditing() {
    setEditing(null);
    formHeading.current?.focus();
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
      <h2 tabIndex={-1}>Product management</h2>
      <section className="admin-panel">
        <h3 id="product-form-heading" tabIndex={-1} ref={formHeading}>{editing ? "Edit product" : "Add product"}</h3>
        {editing && <p>Correct details for this package. Add a new product for a different package.</p>}
        <Notice notice={notice} />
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
                  defaultValue={editing?.[name] ?? ""}
                />
              </div>
            ))}
          </fieldset>
          <div className="admin-form-actions">
            <button className="account-button account-primary" type="submit" disabled={saving}>
              {saving ? "Saving…" : editing ? "Save changes" : "Add product"}
            </button>
            {editing && <button className="account-button" type="button" onClick={finishEditing} disabled={saving}>Cancel</button>}
          </div>
        </form>
      </section>
      <ProductList key={revision} saving={saving} onEdit={setEditing} />
    </section>
  );
}
