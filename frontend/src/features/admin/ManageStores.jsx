import { Fragment, useEffect, useId, useState } from "react";
import { Link } from "react-router";
import useApiData from "../../api/useApiData.js";
import LoadError from "../../components/LoadError.jsx";
import Notice from "../../components/Notice.jsx";
import { useAuth } from "../auth/useAuth.js";
import StoreForm from "../stores/StoreForm.jsx";
import { storeAddress, storeName } from "../stores/storeText.js";
import "../stores/Stores.css";

function byRetailerThenId(a, b) {
  return a.retailer_name.localeCompare(b.retailer_name) || a.store_id - b.store_id;
}

function StoreTable({ stores, retailers, editingId, onEdit, onSave }) {
  const captionId = useId();

  return (
    <div className="store-table-scroll" role="region" aria-labelledby={captionId} tabIndex={0}>
      <table>
        <caption id={captionId}>All stores ({stores.length})</caption>
        <thead>
          <tr>
            <th scope="col">Store ID</th>
            <th scope="col">Store</th>
            <th scope="col">Address</th>
            <th scope="col">Coordinates</th>
            <th scope="col"><span className="visually-hidden">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {stores.map((store) => (
            <Fragment key={store.store_id}>
              <tr>
                <td>{store.store_id}</td>
                <th scope="row"><Link to={`/stores/${store.store_id}`}>{storeName(store)}</Link></th>
                <td>{storeAddress(store)}</td>
                <td>
                  {store.latitude === null ? "—" : `${Number(store.latitude)}, ${Number(store.longitude)}`}
                </td>
                <td>
                  {editingId !== store.store_id && (
                    <button
                      type="button"
                      onClick={() => onEdit(store.store_id)}
                      aria-label={`Edit store ${store.store_id}, ${storeName(store)}`}
                    >
                      Edit
                    </button>
                  )}
                </td>
              </tr>
              {editingId === store.store_id && (
                <tr className="store-edit-row">
                  <td colSpan={5}>
                    <h4 className="visually-hidden">Edit store {store.store_id}</h4>
                    <StoreForm
                      store={store}
                      retailers={retailers}
                      submitLabel="Save changes"
                      onSubmit={(values) => onSave(store, values)}
                      onCancel={() => onEdit(null)}
                    />
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function ManageStores() {
  const { request } = useAuth();
  const stores = useApiData("/api/stores");
  const retailers = useApiData("/api/retailers");
  const [notice, setNotice] = useState(null);
  const [editingId, setEditingId] = useState(null);

  useEffect(() => {
    document.title = "OpenGrocery | Manage stores";
  }, []);

  async function save(path, method, values, describe) {
    try {
      const { store } = await request(path, { method, body: values });
      stores.setData((current) => {
        const others = current.stores.filter((existing) => existing.store_id !== store.store_id);
        const previous = current.stores.find((existing) => existing.store_id === store.store_id);
        const merged = { ...store, priced_products: previous?.priced_products ?? 0 };
        return { stores: [...others, merged].sort(byRetailerThenId) };
      });
      setNotice({ kind: "success", text: describe(store) });
      setEditingId(null);
      return true;
    } catch (error) {
      if (error.name !== "AbortError") setNotice({ kind: "error", text: error.message });
      return false;
    }
  }

  function addStore(values) {
    return save("/api/admin/stores", "POST", values,
      (store) => `Added store ${store.store_id}: ${storeName(store)}, ${storeAddress(store)}.`);
  }

  function editStore(store, values) {
    return save(`/api/admin/stores/${store.store_id}`, "PATCH", values,
      (saved) => `Saved store ${saved.store_id}: ${storeName(saved)}, ${storeAddress(saved)}.`);
  }

  const loadFailed = stores.status === "error" || retailers.status === "error";

  return (
    <section className="stores-page">
      <h2 tabIndex={-1}>Manage stores</h2>
      <p>Add a branch for an existing retailer or correct a branch&apos;s details. Stores are never deleted, because price records refer to them.</p>
      <Notice notice={notice} />

      {(stores.status === "loading" || retailers.status === "loading") && !loadFailed && <p>Loading stores…</p>}
      {loadFailed && (
        <LoadError
          error={stores.error ?? retailers.error}
          messages={{ 401: "Please log in as an administrator.", 403: "Store management is for administrator accounts only." }}
          fallback="Could not load stores."
        />
      )}
      {stores.status === "ready" && retailers.status === "ready" && (
        <>
          <h3>Add a store</h3>
          <StoreForm retailers={retailers.data.retailers} submitLabel="Add store" onSubmit={addStore} />
          <StoreTable
            stores={stores.data.stores}
            retailers={retailers.data.retailers}
            editingId={editingId}
            onEdit={setEditingId}
            onSave={editStore}
          />
        </>
      )}
    </section>
  );
}
