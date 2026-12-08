import { useEffect, useId, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import useApiData from "../../api/useApiData.js";
import { useAuth } from "../auth/useAuth.js";
import LoadError from "../../components/LoadError.jsx";
import Notice from "../../components/Notice.jsx";
import { LIST_ACCESS_MESSAGES } from "./accessMessages.js";
import formatQuantity from "./formatQuantity.js";
import "./ShoppingLists.css";
import useCustomerActions from "./useCustomerActions.js";

function CreateListForm({ onCreate, focus }) {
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
        autoFocus={focus}
        value={name}
        onChange={(event) => setName(event.target.value)}
        maxLength={100}
        required
      />
      <button className="button-primary" type="submit" disabled={saving}>
        {saving ? "Creating…" : "Create list"}
      </button>
    </form>
  );
}

function ListCards({ lists }) {
  return (
    <section className="list-overview">
      <h2>Your shopping lists</h2>
      <ul className="record-list" role="list">
        {lists.map((list) => (
          <li className="list-card" key={list.list_id}>
            <div>
              <h3><Link to={"/lists/" + list.list_id}>{list.name}</Link></h3>
              <p className="record-meta">
                {list.distinct_products} {list.distinct_products === 1 ? "product" : "products"} ·
                {" "}{formatQuantity(list.total_quantity)} total quantity
              </p>
              <p className="record-meta">Created <time dateTime={list.created_at}>{list.created_at.split("T")[0]}</time></p>
            </div>
            {list.distinct_products > 0 && (
              <Link className="button" to={"/lists/" + list.list_id + "/compare"}
                aria-label={"Compare store totals for " + list.name}>
                Compare store totals
              </Link>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}


export default function ShoppingLists() {
  const { request, user } = useAuth();
  const { reportFailure, reportSuccess } = useCustomerActions();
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
      navigate(location.pathname + location.search, { replace: true, state: null });
    }
  }, [location, navigate]);

  async function createList(name) {
    try {
      const { list } = await request("/api/lists", { method: "POST", body: { name } });
      setData((current) => ({ lists: [list, ...current.lists] }));
      setNotice({ kind: "success", text: `Created "${list.name}".` });
      reportSuccess();
      return true;
    } catch (createError) {
      if (createError.name !== "AbortError") {
        setNotice({ kind: "error", text: createError.message });
        reportFailure(createError.message);
      }
      return false;
    }
  }

  const lists = data?.lists ?? [];

  return (
    <section className="shopping-lists">
      <h1 tabIndex={-1}>My shopping lists</h1>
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
          <CreateListForm onCreate={createList} focus={new URLSearchParams(location.search).has("create")} />
          {lists.length === 0
            ? <p>You have no shopping lists yet. Create one above.</p>
            : <ListCards lists={lists} />}
        </>
      )}
    </section>
  );
}
