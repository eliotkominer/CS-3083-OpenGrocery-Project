import { Fragment, useId } from "react";
import { Link } from "react-router";
import StoreForm from "../stores/StoreForm.jsx";
import { storeAddress, storeCoordinates, storeName } from "../stores/storeText.js";

const COLUMN_COUNT = 5;

function StoreRow({ store, editing, onEdit, onCancel }) {
  return (
    <tr>
      <td className="admin-inventory-wide">{store.store_id}</td>
      <th scope="row">
        <Link to={`/stores/${store.store_id}`}>{storeName(store)}</Link>
        <small className="admin-inventory-mobile">{storeAddress(store)} · Store {store.store_id}</small>
      </th>
      <td className="admin-inventory-wide">{storeAddress(store)}</td>
      <td className="admin-inventory-wide">{storeCoordinates(store) ?? "—"}</td>
      <td>
        <button type="button" className="admin-editor-action" id={"edit-store-" + store.store_id} aria-expanded={editing}
          onClick={() => editing ? onCancel(store.store_id) : onEdit(store.store_id)}
          aria-label={`Edit store ${store.store_id}, ${storeName(store)}`}>
          Edit
        </button>
      </td>
    </tr>
  );
}

// Every store, each with its own edit form opened in the row below it.
// Several forms can be open at once; rows are keyed by store ID, so an open
// form keeps its draft when the list is reloaded after another save.
export default function StoreEditorTable({ stores, filtered, retailers, editingIds, saving, onInvalid, onEdit, onCancel, onSave }) {
  const captionId = useId();

  return (
    <div className="store-table-scroll store-editor-table" role="region" aria-labelledby={captionId} tabIndex={0}>
      <table>
        <caption id={captionId}>{filtered ? "Matching stores" : "All stores"} ({stores.length})</caption>
        <thead>
          <tr>
            <th scope="col" className="admin-inventory-wide">Store ID</th>
            <th scope="col">Store</th>
            <th scope="col" className="admin-inventory-wide">Address</th>
            <th scope="col" className="admin-inventory-wide">Coordinates</th>
            <th scope="col"><span className="visually-hidden">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {stores.map((store) => {
            const editing = editingIds.has(store.store_id);
            return (
              <Fragment key={store.store_id}>
                <StoreRow store={store} editing={editing} onEdit={onEdit} onCancel={onCancel} />
                {editing && (
                  <tr className="store-edit-row">
                    <td colSpan={COLUMN_COUNT}>
                      <h3>Edit store {store.store_id}</h3>
                      <p className="record-meta">{storeName(store)} · {storeAddress(store)}</p>
                      <StoreForm
                        store={store}
                        retailers={retailers}
                        submitLabel="Save changes"
                        focus
                        saving={saving}
                        onInvalid={onInvalid}
                        onSubmit={(values) => onSave(store, values)}
                        onCancel={() => {
                          onCancel(store.store_id);
                          document.getElementById("edit-store-" + store.store_id)?.focus();
                        }}
                      />
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
