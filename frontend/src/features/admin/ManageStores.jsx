import { useEffect, useState } from "react";
import useApiData from "../../api/useApiData.js";
import LoadError from "../../components/LoadError.jsx";
import Notice from "../../components/Notice.jsx";
import { useAuth } from "../auth/useAuth.js";
import StoreForm from "../stores/StoreForm.jsx";
import { storeAddress, storeName } from "../stores/storeText.js";
import StoreEditorTable from "./StoreEditorTable.jsx";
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
  const { request } = useAuth();
  const stores = useApiData("/api/stores");
  const retailers = useApiData("/api/retailers");
  const [notice, setNotice] = useState(null);
  const [editingIds, setEditingIds] = useState(() => new Set());

  useEffect(() => {
    document.title = "OpenGrocery | Manage stores";
  }, []);

  // Sends one add or edit. On success, shows what was saved and reloads the
  // full store list from the server as confirmation.
  async function save(path, method, values, verb) {
    let saved;
    try {
      ({ store: saved } = await request(path, { method, body: values }));
    } catch (error) {
      if (error.name !== "AbortError") setNotice({ kind: "error", text: error.message });
      return false;
    }

    const refreshed = await stores.reload();
    setNotice({
      kind: "success",
      text: describeSaved(verb, saved)
        + (refreshed ? "" : " The store list could not be refreshed; reload the page to see it."),
    });
    return true;
  }

  function addStore(values) {
    return save("/api/admin/stores", "POST", values, "Added");
  }

  async function editStore(store, values) {
    const saved = await save(`/api/admin/stores/${store.store_id}`, "PATCH", values, "Saved");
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

      {failed && <LoadError error={failed.error} messages={ACCESS_MESSAGES} fallback="Could not load stores." />}
      {!failed && loading && <p>Loading stores…</p>}
      {!failed && !loading && (
        <>
          <h3>Add a store</h3>
          <StoreForm retailers={retailers.data.retailers} submitLabel="Add store" onSubmit={addStore} />
          <StoreEditorTable
            stores={stores.data.stores}
            retailers={retailers.data.retailers}
            editingIds={editingIds}
            onEdit={(id) => setEditingIds((ids) => new Set(ids).add(id))}
            onCancel={(id) => setEditingIds((ids) => withoutId(ids, id))}
            onSave={editStore}
          />
        </>
      )}
    </section>
  );
}
