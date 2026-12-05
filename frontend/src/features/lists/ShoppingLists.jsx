import { useEffect, useId, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import useApiData from "../../api/useApiData.js";
import { useAuth } from "../auth/useAuth.js";
import LoadError from "../../components/LoadError.jsx";
import Notice from "../../components/Notice.jsx";
import { LIST_ACCESS_MESSAGES } from "./accessMessages.js";
import formatQuantity from "./formatQuantity.js";
import "./ShoppingLists.css";

function CreateListForm({ onCreate }) {
  const inputId = useId();
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    const created = await onCreate(name);
    setSaving(false);

    if (created) {
      setName("");
    }
  }

  return (
    <form className="inline-form" onSubmit={handleSubmit}>
      <label htmlFor={inputId}>New list name</label>
      <input
        id={inputId}
        value={name}
        onChange={(event) => setName(event.target.value)}
        maxLength={100}
        required
      />
      <button type="submit" disabled={saving}>
        {saving ? "Creating…" : "Create list"}
      </button>
    </form>
  );
}

function ListTable({ lists }) {
  const captionId = useId();

  return (
    <div className="list-table-scroll" role="region" aria-labelledby={captionId} tabIndex={0}>
      <table>
        <caption id={captionId}>Your shopping lists</caption>
        <thead>
          <tr>
            <th scope="col">List</th>
            <th scope="col">Products</th>
            <th scope="col">Total quantity</th>
            <th scope="col">Created on</th>
            <th scope="col">Prices</th>
          </tr>
        </thead>
        <tbody>
          {lists.map((list) => (
            <tr key={list.list_id}>
              <th scope="row">
                <Link to={`/lists/${list.list_id}`}>{list.name}</Link>
              </th>
              <td>{list.distinct_products}</td>
              <td>{formatQuantity(list.total_quantity)}</td>
              <td>
                <time dateTime={list.created_at}>{list.created_at.split("T")[0]}</time>
              </td>
              <td>
                {list.distinct_products > 0 && (
                  <Link
                    to={`/lists/${list.list_id}/compare`}
                    aria-label={`Compare store totals for ${list.name}`}
                  >
                    Compare stores
                  </Link>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function ShoppingLists() {
  const { request, user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [notice, setNotice] = useState(location.state?.userId === user.user_id ? location.state.notice : null);
  const { status, data, error, setData } = useApiData("/api/lists");

  useEffect(() => {
    document.title = "OpenGrocery | My Shopping Lists";
  }, []);

  // A notice passed from another page (such as after deleting a list) is
  // shown once; clear it from history so a refresh does not repeat it.
  useEffect(() => {
    if (location.state?.notice) {
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location, navigate]);

  async function createList(name) {
    try {
      const { list } = await request("/api/lists", { method: "POST", body: { name } });
      setData((current) => ({ lists: [list, ...current.lists] }));
      setNotice({ kind: "success", text: `Created "${list.name}".` });
      return true;
    } catch (createError) {
      if (createError.name !== "AbortError") setNotice({ kind: "error", text: createError.message });
      return false;
    }
  }

  const lists = data?.lists ?? [];

  return (
    <section className="shopping-lists">
      <h2 tabIndex={-1}>My shopping lists</h2>
      <Notice notice={notice} />

      {status === "loading" && <p>Loading shopping lists…</p>}
      {status === "error" && (
        <LoadError
          error={error}
          messages={LIST_ACCESS_MESSAGES}
          fallback="Could not load shopping lists."
        />
      )}
      {status === "ready" && (
        <>
          <CreateListForm onCreate={createList} />
          {lists.length === 0
            ? <p>You have no shopping lists yet. Create one above.</p>
            : <ListTable lists={lists} />}
        </>
      )}
    </section>
  );
}
