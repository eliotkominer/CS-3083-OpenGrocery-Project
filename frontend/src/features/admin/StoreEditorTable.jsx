import { Fragment, useId } from "react";
import { Link } from "react-router";
import StoreForm from "../stores/StoreForm.jsx";
import { storeAddress, storeCoordinates, storeName } from "../stores/storeText.js";

const COLUMN_COUNT = 5;

function StoreRow({ store, editing, onEdit }) {
  return (
    <tr>
      <td>{store.store_id}</td>
      <th scope="row"><Link to={`/stores/${store.store_id}`}>{storeName(store)}</Link></th>
      <td>{storeAddress(store)}</td>
      <td>{storeCoordinates(store) ?? "—"}</td>
      <td>
        {!editing && (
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
  );
}

// Every store, each with its own edit form opened in the row below it.
// Several forms can be open at once; rows are keyed by store ID, so an open
// form keeps its draft when the list is reloaded after another save.
export default function StoreEditorTable({ stores, retailers, editingIds, saving, onInvalid, onEdit, onCancel, onSave }) {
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
          {stores.map((store) => {
            const editing = editingIds.has(store.store_id);
            return (
              <Fragment key={store.store_id}>
                <StoreRow store={store} editing={editing} onEdit={onEdit} />
                {editing && (
                  <tr className="store-edit-row">
                    <td colSpan={COLUMN_COUNT}>
                      <h4 className="visually-hidden">Edit store {store.store_id}</h4>
                      <StoreForm
                        store={store}
                        retailers={retailers}
                        submitLabel="Save changes"
                        saving={saving}
                        onInvalid={onInvalid}
                        onSubmit={(values) => onSave(store, values)}
                        onCancel={() => onCancel(store.store_id)}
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
