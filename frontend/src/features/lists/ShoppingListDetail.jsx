import { useEffect, useId, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import useApiData from "../../api/useApiData.js";
import { useAuth } from "../auth/useAuth.js";
import LoadError from "../../components/LoadError.jsx";
import Notice from "../../components/Notice.jsx";
import { LIST_ACCESS_MESSAGES } from "./accessMessages.js";
import formatQuantity from "./formatQuantity.js";
import "./ShoppingLists.css";
import useCustomerActions from "./useCustomerActions.js";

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
        autoFocus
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

function ItemRow({ item, listId, onUpdate, onRemove }) {
  const inputId = useId();
  const savedQuantity = formatQuantity(item.quantity);
  const [quantity, setQuantity] = useState(savedQuantity);
  const [previous, setPrevious] = useState(savedQuantity);
  const [busy, setBusy] = useState(false);
  if (previous !== savedQuantity) {
    setPrevious(savedQuantity);
    setQuantity(savedQuantity);
  }
  const unchanged = Number(quantity) === Number(item.quantity);

  async function handleSave(event) {
    event.preventDefault();
    setBusy(true);
    await onUpdate(item, quantity);
    setBusy(false);
  }

  async function handleRemove() {
    setBusy(true);
    if (!(await onRemove(item))) setBusy(false);
  }

  return (
    <li className="list-item">
      <div>
        <h3><Link to={"/products/" + item.product_id} state={{ listId }}>{item.name}</Link></h3>
        <p className="record-meta">{[item.brand, item.variant, formatQuantity(item.package_size) + " " + item.unit].filter(Boolean).join(" · ")}</p>
      </div>
      <form className="quantity-form" onSubmit={handleSave}>
        <div>
          <label htmlFor={inputId}>Quantity<span className="visually-hidden"> of {item.name}</span></label>
          <input id={inputId} type="number" inputMode="decimal" min="0.01" step="0.01"
            value={quantity} onChange={(event) => setQuantity(event.target.value)} required />
        </div>
        <button type="submit" disabled={busy || unchanged}>Save</button>
        <button type="button" className="danger" onClick={handleRemove} disabled={busy} aria-label={"Remove " + item.name}>Remove</button>
      </form>
    </li>
  );
}

function ListItems({ items, listId, onUpdate, onRemove }) {
  return (
    <section>
      <h2>Items on this list</h2>
      <ul className="record-list" role="list">
        {items.map((item) => (
          <ItemRow key={item.product_id} item={item} listId={listId} onUpdate={onUpdate} onRemove={onRemove} />
        ))}
      </ul>
    </section>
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
  const searchId = useId();
  const catalog = useApiData("/api/products");
  const [selected, setSelected] = useState("");
  const [search, setSearch] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [saving, setSaving] = useState(false);

  const onList = new Set(items.map((item) => item.product_id));
  const available = (catalog.data?.products ?? []).filter(
    (product) => !onList.has(product.product_id),
  );

  const term = search.trim().toLowerCase();
  const options = available.filter((product) => String(product.product_id) === selected || describeProduct(product).toLowerCase().includes(term));

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    const added = await onAdd(Number(selected), quantity);
    setSaving(false);

    if (added) {
      setSelected("");
      setSearch("");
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
      <div className="filter-field">
        <label htmlFor={searchId}>Find a product</label>
        <input id={searchId} type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
      </div>
      <div className="filter-field">
      <label htmlFor={productId}>Product</label>
      <select
        id={productId}
        value={selected}
        onChange={(event) => setSelected(event.target.value)}
        required
      >
        <option value="">Choose a product</option>
        {options.map((product) => (
          <option key={product.product_id} value={product.product_id}>
            {describeProduct(product)}
          </option>
        ))}
      </select>
      {options.length === 0 && <p className="record-meta" role="status">No matching products.</p>}
      </div>
      <div className="filter-field list-entry-quantity">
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
      </div>
      <button className="button-primary" type="submit" disabled={saving}>Add to list</button>
    </form>
  );
}

function ListEditor({ listId }) {
  const { request: apiRequest, user } = useAuth();
  const navigate = useNavigate();
  const { status, data, error, setData } = useApiData(`/api/lists/${encodeURIComponent(listId)}`);
  const [notice, setNotice] = useState(null);
  const { reportFailure, reportSuccess } = useCustomerActions();
  const [renaming, setRenaming] = useState(false);
  const renameButton = useRef(null);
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
      reportSuccess();
      return result ?? true;
    } catch (requestError) {
      if (requestError.name !== "AbortError") {
        setNotice({ kind: "error", text: requestError.message });
        reportFailure(requestError.message);
      }
      return null;
    }
  }

  const listPath = `/api/lists/${data?.list.list_id}`;

  function closeRename() {
    setRenaming(false);
    renameButton.current?.focus();
  }

  async function renameList(name) {
    const result = await attempt(
      () => apiRequest(listPath, { method: "PATCH", body: { name } }),
      ({ list }) => `Renamed the list to "${list.name}".`,
    );
    if (result) {
      setData((current) => ({ ...current, list: result.list }));
      closeRename();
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
        // Match the server's order: name, then product ID.
        items: [...current.items, result.item]
          .sort((a, b) => a.name.localeCompare(b.name) || a.product_id - b.product_id),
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
        <h1 tabIndex={-1}>Shopping list</h1>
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
      <h1 tabIndex={-1}>{list.name}</h1>
      <p className="list-meta">
        Created on <time dateTime={list.created_at}>{list.created_at.split("T")[0]}</time>
        {" · "}
        {items.length} {items.length === 1 ? "product" : "products"}
      </p>

      <div className="list-actions">
        {items.length > 0 && (
          <Link className="button button-primary" to={`/lists/${list.list_id}/compare`}>Compare store totals</Link>
        )}
        <button type="button" ref={renameButton} aria-expanded={renaming} onClick={() => setRenaming(!renaming)}>Rename list</button>
        <button type="button" className="danger" onClick={deleteList}>Delete list</button>
      </div>
      {renaming && (
        <RenameForm
          currentName={list.name}
          onRename={renameList}
          onCancel={closeRename}
        />
      )}

      <Notice notice={notice} />

      {items.length === 0
        ? <p>This list has no items yet. Add a product below.</p>
        : <ListItems items={items} listId={list.list_id} onUpdate={updateItem} onRemove={removeItem} />}

      <section className="list-entry-section">
        <h2>Add a product</h2>
        <AddItemForm items={items} onAdd={addItem} />
      </section>
    </>
  );
}

export default function ShoppingListDetail() {
  const { listId } = useParams();

  return (
    <section className="shopping-lists">
      <Link className="back-link" to="/lists">Back to my shopping lists</Link>
      <ListEditor key={listId} listId={listId} />
    </section>
  );
}
