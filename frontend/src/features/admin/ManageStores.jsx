import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import useApiData from "../../api/useApiData.js";
import LoadError from "../../components/LoadError.jsx";
import Notice from "../../components/Notice.jsx";
import StoreForm from "../stores/StoreForm.jsx";
import { storeAddress, storeName } from "../stores/storeText.js";
import StoreEditorTable from "./StoreEditorTable.jsx";
import useAdminActionNotice from "./useAdminActionNotice.js";
import "../stores/Stores.css";

const ACCESS_MESSAGES = {
  401: "Please log in as an administrator.",
  403: "Store management is for administrator accounts only.",
};

function describeSaved(verb, store) {
  return `${verb} store ${store.store_id}: ${storeName(store)}, ${storeAddress(store)}.`;
}

function withoutId(ids, id) {
  const next = new Set(ids);
  next.delete(id);
  return next;
}

export default function ManageStores() {
  const { notice, saving, revision, save, reportInvalid } = useAdminActionNotice("stores");
  const { reload, ...stores } = useApiData("/api/stores");
  const retailers = useApiData("/api/retailers");
  const [params, setParams] = useSearchParams();
  const adding = params.get("form") === "add";
  const addTrigger = useRef(null);
  const searchField = useRef(null);
  const [inventorySearch, setInventorySearch] = useState("");
  const [inventoryRetailer, setInventoryRetailer] = useState("");
  const [editingIds, setEditingIds] = useState(() => new Set());
  const loadedRevision = useRef(revision);

  useEffect(() => {
    document.title = "OpenGrocery | Manage stores";
  }, []);

  useEffect(() => {
    if (revision === loadedRevision.current) return;
    loadedRevision.current = revision;
    void reload();
  }, [reload, revision]);

  function addStore(values) {
    return save("/api/admin/stores", { method: "POST", body: values }, ({ store }) => describeSaved("Added", store));
  }

  async function editStore(store, values) {
    const saved = await save(`/api/admin/stores/${store.store_id}`, { method: "PATCH", body: values },
      (result) => describeSaved("Saved", result.store));
    if (saved) setEditingIds((ids) => withoutId(ids, store.store_id));
    return saved;
  }

  const loading = stores.status === "loading" || retailers.status === "loading";
  const failed = stores.status === "error" ? stores : retailers.status === "error" ? retailers : null;
  const term = inventorySearch.trim().toLowerCase();
  const filtered = Boolean(term || inventoryRetailer);
  const visibleStores = (stores.data?.stores ?? []).filter((store) => editingIds.has(store.store_id)
    || ((!inventoryRetailer || String(store.retailer_id) === inventoryRetailer)
      && (!term || [storeName(store), storeAddress(store), String(store.store_id)].some((value) => value.toLowerCase().includes(term)))));

  return (
    <section className="stores-page manage-store-inventory">
      <header className="admin-page-heading">
        <h1 tabIndex={-1}>Manage stores</h1>
        <button className="button-primary" ref={addTrigger} type="button" disabled={saving}
          onClick={() => setParams({ form: "add" })}>New store</button>
      </header>
      <Notice notice={notice} />
      {saving && <p role="status">Saving store…</p>}
      {stores.refreshError && <LoadError fallback="The store list could not be refreshed. Reload the page to see the latest stores." />}

      {failed && <LoadError error={failed.error} messages={ACCESS_MESSAGES} fallback="Could not load stores." />}
      {!failed && loading && <p>Loading stores…</p>}
      {!failed && !loading && (
        <>
          {(adding || (saving && editingIds.size === 0)) && (
            <section className="admin-panel">
              <h2>Add a store</h2>
              <StoreForm retailers={retailers.data.retailers} submitLabel="Add store" onSubmit={addStore}
                saving={saving} onInvalid={reportInvalid} focus={adding}
                onCancel={() => { setParams({}); addTrigger.current?.focus(); }} />
            </section>
          )}
          <search className="filter-bar">
            <div className="filter-field filter-search">
              <label htmlFor="inventory-store-search">Search stores</label>
              <input id="inventory-store-search" ref={searchField} type="search" value={inventorySearch}
                onChange={(event) => setInventorySearch(event.target.value)} placeholder="Retailer, branch, or address" />
            </div>
            <div className="filter-field">
              <label htmlFor="inventory-store-retailer">Filter by retailer</label>
              <select id="inventory-store-retailer" value={inventoryRetailer} onChange={(event) => setInventoryRetailer(event.target.value)}>
                <option value="">All retailers</option>
                {retailers.data.retailers.map((retailer) => <option key={retailer.retailer_id} value={retailer.retailer_id}>{retailer.name}</option>)}
              </select>
            </div>
            {filtered && (
              <button type="button" onClick={() => { setInventorySearch(""); setInventoryRetailer(""); searchField.current?.focus(); }}>Clear filters</button>
            )}
          </search>
          {filtered && editingIds.size > 0 && <p className="record-meta">Open editors stay visible when you filter.</p>}
          {visibleStores.length === 0 ? (
            <p role="status">{filtered ? "No stores match these filters." : "No stores are listed yet."}</p>
          ) : <StoreEditorTable
            stores={visibleStores}
            filtered={filtered}
            retailers={retailers.data.retailers}
            editingIds={editingIds}
            saving={saving}
            onInvalid={reportInvalid}
            onEdit={(id) => setEditingIds((ids) => new Set(ids).add(id))}
            onCancel={(id) => setEditingIds((ids) => withoutId(ids, id))}
            onSave={editStore}
          />}
        </>
      )}
    </section>
  );
}
