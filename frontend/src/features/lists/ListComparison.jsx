import { useEffect, useId } from "react";
import { Link, useParams } from "react-router";
import useApiData from "../../api/useApiData.js";
import LoadError from "../../components/LoadError.jsx";
import { LIST_ACCESS_MESSAGES } from "./accessMessages.js";
import "./ShoppingLists.css";

function storeName(store) {
  return store.branch_name ? `${store.retailer_name}, ${store.branch_name}` : store.retailer_name;
}

function itemLabel(item) {
  return item.variant ? `${item.name} (${item.variant})` : item.name;
}

function StoreAddress({ store }) {
  return (
    <>
      {store.street}<br />
      {store.city}, {store.state} {store.zip_code}
    </>
  );
}

function CompleteStores({ stores }) {
  const captionId = useId();
  const lowestTotal = stores[0].total;

  return (
    <div className="list-table-scroll" role="region" aria-labelledby={captionId} tabIndex={0}>
      <table>
        <caption id={captionId}>Stores with a price for every item</caption>
        <thead>
          <tr>
            <th scope="col">Store</th>
            <th scope="col">Address</th>
            <th scope="col">List total</th>
          </tr>
        </thead>
        <tbody>
          {stores.map((store) => (
            <tr key={store.store_id}>
              <th scope="row">{storeName(store)}</th>
              <td><StoreAddress store={store} /></td>
              <td>
                ${store.total}
                {store.total === lowestTotal && <strong className="badge">Cheapest</strong>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function IncompleteStores({ stores, itemCount }) {
  const captionId = useId();

  return (
    <div className="list-table-scroll" role="region" aria-labelledby={captionId} tabIndex={0}>
      <table>
        <caption id={captionId}>Stores missing a price for some items</caption>
        <thead>
          <tr>
            <th scope="col">Store</th>
            <th scope="col">Address</th>
            <th scope="col">Items priced</th>
            <th scope="col">No recorded price</th>
          </tr>
        </thead>
        <tbody>
          {stores.map((store) => (
            <tr key={store.store_id}>
              <th scope="row">{storeName(store)}</th>
              <td><StoreAddress store={store} /></td>
              <td>{store.priced_items} of {itemCount}</td>
              <td>{store.missing_items.map(itemLabel).join(", ")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ComparisonResults({ listId }) {
  const { status, data, error } = useApiData(`/api/lists/${encodeURIComponent(listId)}/compare`);
  const listName = data?.list.name;

  useEffect(() => {
    document.title = listName
      ? `OpenGrocery | ${listName} — Store Comparison`
      : "OpenGrocery | Store Comparison";
  }, [listName]);

  if (status === "loading") {
    return <p>Comparing stores…</p>;
  }
  if (status === "error") {
    return (
      <>
        <h2 tabIndex={-1}>Store comparison</h2>
        <LoadError
          error={error}
          messages={LIST_ACCESS_MESSAGES}
          fallback="Could not compare stores for this list."
        />
      </>
    );
  }

  const { list, item_count: itemCount, stores } = data;
  const complete = stores.filter((store) => store.complete);
  const incomplete = stores.filter((store) => !store.complete);
  const cheapest = complete.filter((store) => store.total === complete[0]?.total);

  return (
    <>
      <h2 tabIndex={-1}>{list.name}: store comparison</h2>
      <p className="list-meta">
        Totals use each store's latest recorded price for every item on the list,
        multiplied by its quantity.
      </p>

      {itemCount === 0 && (
        <p>
          This list has no items yet.{" "}
          <Link to={`/lists/${list.list_id}`}>Add products</Link> to compare stores.
        </p>
      )}

      {itemCount > 0 && (
        <>
          <p className="comparison-summary">
            {cheapest.length === 0 && "No store has a recorded price for every item on this list."}
            {cheapest.length === 1 &&
              `Cheapest complete basket: ${storeName(cheapest[0])} at $${cheapest[0].total}.`}
            {cheapest.length > 1 &&
              `Cheapest complete basket: $${cheapest[0].total}, tied between ${cheapest.map(storeName).join(" and ")}.`}
          </p>
          {complete.length > 0 && <CompleteStores stores={complete} />}
          {incomplete.length > 0 && (
            <IncompleteStores stores={incomplete} itemCount={itemCount} />
          )}
        </>
      )}
    </>
  );
}

export default function ListComparison() {
  const { listId } = useParams();

  return (
    <section className="shopping-lists">
      <Link to={`/lists/${encodeURIComponent(listId)}`}>Back to the list</Link>
      <ComparisonResults key={listId} listId={listId} />
    </section>
  );
}
