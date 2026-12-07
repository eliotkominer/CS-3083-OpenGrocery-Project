import { useEffect, useRef, useState } from "react";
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

  return (
    <section className="stores-page">
      <h2 tabIndex={-1}>Manage stores</h2>
      <p>
        Add a branch for an existing retailer or correct a branch&apos;s details. Stores are never
        deleted, because price records refer to them.
      </p>
      <Notice notice={notice} />
      {saving && <p role="status">Saving store…</p>}
      {stores.refreshError && <LoadError fallback="The store list could not be refreshed. Reload the page to see the latest stores." />}

      {failed && <LoadError error={failed.error} messages={ACCESS_MESSAGES} fallback="Could not load stores." />}
      {!failed && loading && <p>Loading stores…</p>}
      {!failed && !loading && (
        <>
          <h3>Add a store</h3>
          <StoreForm retailers={retailers.data.retailers} submitLabel="Add store" onSubmit={addStore}
            saving={saving} onInvalid={reportInvalid} />
          <StoreEditorTable
            stores={stores.data.stores}
            retailers={retailers.data.retailers}
            editingIds={editingIds}
            saving={saving}
            onInvalid={reportInvalid}
            onEdit={(id) => setEditingIds((ids) => new Set(ids).add(id))}
            onCancel={(id) => setEditingIds((ids) => withoutId(ids, id))}
            onSave={editStore}
          />
        </>
      )}
    </section>
  );
}
