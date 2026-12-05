import { useEffect, useId, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import useApiData from "../../api/useApiData.js";
import { useAuth } from "../auth/useAuth.js";
import LoadError from "../../components/LoadError.jsx";
import Notice from "../../components/Notice.jsx";
import { LIST_ACCESS_MESSAGES } from "./accessMessages.js";
import formatQuantity from "./formatQuantity.js";
import "./ShoppingLists.css";

function RenameForm({ currentName, onRename, onCancel }) {
  const inputId = useId();
  const [name, setName] = useState(currentName);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    await onRename(name);
    setSaving(false);
  }

  return (
    <form className="inline-form" onSubmit={handleSubmit}>
      <label htmlFor={inputId}>List name</label>
      <input
        id={inputId}
        value={name}
        onChange={(event) => setName(event.target.value)}
        maxLength={100}
        required
      />
      <button type="submit" disabled={saving}>Save name</button>
      <button type="button" onClick={onCancel}>Cancel</button>
    </form>
  );
}

function ItemRow({ item, onUpdate, onRemove }) {
  const inputId = useId();
  const [quantity, setQuantity] = useState(formatQuantity(item.quantity));
  const [busy, setBusy] = useState(false);
  const unchanged = Number(quantity) === Number(item.quantity);

  async function handleSave(event) {
    event.preventDefault();
    setBusy(true);
    await onUpdate(item, quantity);
    setBusy(false);
  }

  async function handleRemove() {
    setBusy(true);
    const removed = await onRemove(item);
    if (!removed) {
      setBusy(false);
    }
  }

  return (
    <tr>
      <th scope="row">
        <Link to={`/products/${item.product_id}`}>{item.name}</Link>
      </th>
      <td>{item.brand ?? "—"}</td>
      <td>{item.variant ?? "—"}</td>
      <td>{formatQuantity(item.package_size)} {item.unit}</td>
      <td>
        <form className="quantity-form" onSubmit={handleSave}>
          <label htmlFor={inputId} className="visually-hidden">
            Quantity of {item.name}
          </label>
          <input
            id={inputId}
            type="number"
            inputMode="decimal"
            min="0.01"
            step="0.01"
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
            required
          />
          <button type="submit" disabled={busy || unchanged}>Save</button>
        </form>
      </td>
      <td>
        <button
          type="button"
          onClick={handleRemove}
          disabled={busy}
          aria-label={`Remove ${item.name}`}
        >
          Remove
        </button>
      </td>
    </tr>
  );
}

function ItemTable({ items, onUpdate, onRemove }) {
  const captionId = useId();

  return (
    <div className="list-table-scroll" role="region" aria-labelledby={captionId} tabIndex={0}>
      <table>
        <caption id={captionId}>Items on this list</caption>
        <thead>
          <tr>
            <th scope="col">Product</th>
            <th scope="col">Brand</th>
            <th scope="col">Variant</th>
            <th scope="col">Package</th>
            <th scope="col">Quantity</th>
            <th scope="col"><span className="visually-hidden">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <ItemRow
              key={`${item.product_id}-${item.quantity}`}
              item={item}
              onUpdate={onUpdate}
              onRemove={onRemove}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function describeProduct(product) {
  const details = [product.brand, product.variant, `${formatQuantity(product.package_size)} ${product.unit}`]
    .filter(Boolean)
    .join(", ");
  return `${product.name} (${details})`;
}

function AddItemForm({ items, onAdd }) {
  const productId = useId();
  const quantityId = useId();
  const catalog = useApiData("/api/products");
  const [selected, setSelected] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [saving, setSaving] = useState(false);

  const onList = new Set(items.map((item) => item.product_id));
  const available = (catalog.data?.products ?? []).filter(
    (product) => !onList.has(product.product_id),
  );

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    const added = await onAdd(Number(selected), quantity);
    setSaving(false);

    if (added) {
      setSelected("");
      setQuantity("1");
    }
  }

  if (catalog.status === "loading") {
    return <p>Loading products…</p>;
  }
  if (catalog.status === "error") {
    return <p role="alert">Could not load products to add.</p>;
  }
  if (available.length === 0) {
    return <p>Every product in the catalog is already on this list.</p>;
  }

  return (
    <form className="inline-form" onSubmit={handleSubmit}>
      <label htmlFor={productId}>Product</label>
      <select
        id={productId}
        value={selected}
        onChange={(event) => setSelected(event.target.value)}
        required
      >
        <option value="">Choose a product</option>
        {available.map((product) => (
          <option key={product.product_id} value={product.product_id}>
            {describeProduct(product)}
          </option>
        ))}
      </select>
      <label htmlFor={quantityId}>Quantity</label>
      <input
        id={quantityId}
        type="number"
        inputMode="decimal"
        min="0.01"
        step="0.01"
        value={quantity}
        onChange={(event) => setQuantity(event.target.value)}
        required
      />
      <button type="submit" disabled={saving}>Add to list</button>
    </form>
  );
}

function ListEditor({ listId }) {
  const { request: apiRequest, user } = useAuth();
  const navigate = useNavigate();
  const { status, data, error, setData } = useApiData(`/api/lists/${encodeURIComponent(listId)}`);
  const [notice, setNotice] = useState(null);
  const [renaming, setRenaming] = useState(false);
  const listName = data?.list.name;

  useEffect(() => {
    document.title = listName
      ? `OpenGrocery | ${listName} — Shopping List`
      : "OpenGrocery | Shopping List";
  }, [listName]);

  // Runs a change against the API, reporting success or the server's error.
  // Returns the response (or true for an empty one), or null on failure.
  async function attempt(request, successText) {
    try {
      const result = await request();
      const text = successText?.(result);
      if (text) {
        setNotice({ kind: "success", text });
      }
      return result ?? true;
    } catch (requestError) {
      if (requestError.name !== "AbortError") setNotice({ kind: "error", text: requestError.message });
      return null;
    }
  }

  const listPath = `/api/lists/${data?.list.list_id}`;

  async function renameList(name) {
    const result = await attempt(
      () => apiRequest(listPath, { method: "PATCH", body: { name } }),
      ({ list }) => `Renamed the list to "${list.name}".`,
    );
    if (result) {
      setData((current) => ({ ...current, list: result.list }));
      setRenaming(false);
    }
  }

  async function deleteList() {
    if (!window.confirm(`Delete "${listName}" and all of its items?`)) return;

    const result = await attempt(() => apiRequest(listPath, { method: "DELETE" }));
    if (result) {
      navigate("/lists", {
        state: { userId: user.user_id, notice: { kind: "success", text: `Deleted "${listName}".` } },
      });
    }
  }

  async function addItem(productId, quantity) {
    const result = await attempt(
      () => apiRequest(`${listPath}/items`, {
        method: "POST",
        body: { product_id: productId, quantity },
      }),
      ({ item }) => `Added ${item.name}.`,
    );
    if (result) {
      setData((current) => ({
        ...current,
        items: [...current.items, result.item].sort((a, b) => a.name.localeCompare(b.name)),
      }));
    }
    return Boolean(result);
  }

  async function updateItem(item, quantity) {
    const result = await attempt(
      () => apiRequest(`${listPath}/items/${item.product_id}`, {
        method: "PATCH",
        body: { quantity },
      }),
      ({ item: updated }) => `Set ${updated.name} to ${formatQuantity(updated.quantity)}.`,
    );
    if (result) {
      setData((current) => ({
        ...current,
        items: current.items.map((existing) =>
          existing.product_id === result.item.product_id ? result.item : existing),
      }));
    }
  }

  async function removeItem(item) {
    const result = await attempt(
      () => apiRequest(`${listPath}/items/${item.product_id}`, { method: "DELETE" }),
      () => `Removed ${item.name}.`,
    );
    if (result) {
      setData((current) => ({
        ...current,
        items: current.items.filter((existing) => existing.product_id !== item.product_id),
      }));
    }
    return Boolean(result);
  }

  if (status === "loading") {
    return <p>Loading shopping list…</p>;
  }
  if (status === "error") {
    return (
      <>
        <h2 tabIndex={-1}>Shopping list</h2>
        <LoadError
          error={error}
          messages={LIST_ACCESS_MESSAGES}
          fallback="Could not load the shopping list."
        />
      </>
    );
  }

  const { list, items } = data;

  return (
    <>
      <h2 tabIndex={-1}>{list.name}</h2>
      <p className="list-meta">
        Created on <time dateTime={list.created_at}>{list.created_at.split("T")[0]}</time>
        {" · "}
        {items.length} {items.length === 1 ? "product" : "products"}
      </p>

      <div className="list-actions">
        {!renaming && (
          <button type="button" onClick={() => setRenaming(true)}>Rename list</button>
        )}
        <button type="button" className="danger" onClick={deleteList}>Delete list</button>
        {items.length > 0 && (
          <Link to={`/lists/${list.list_id}/compare`}>Compare store totals</Link>
        )}
      </div>
      {renaming && (
        <RenameForm
          currentName={list.name}
          onRename={renameList}
          onCancel={() => setRenaming(false)}
        />
      )}

      <Notice notice={notice} />

      {items.length === 0
        ? <p>This list has no items yet. Add a product below.</p>
        : <ItemTable items={items} onUpdate={updateItem} onRemove={removeItem} />}

      <h3>Add a product</h3>
      <AddItemForm items={items} onAdd={addItem} />
    </>
  );
}

export default function ShoppingListDetail() {
  const { listId } = useParams();

  return (
    <section className="shopping-lists">
      <Link to="/lists">Back to my shopping lists</Link>
      <ListEditor key={listId} listId={listId} />
    </section>
  );
}
