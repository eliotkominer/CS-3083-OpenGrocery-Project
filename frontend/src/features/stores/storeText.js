// A store's display name. Pages also show the store ID, because a retailer
// can have several branches, some without a branch name.
export function storeName(store) {
  return store.branch_name
    ? `${store.retailer_name} — ${store.branch_name}`
    : store.retailer_name;
}

export function storeAddress(store) {
  return `${store.street}, ${store.city}, ${store.state} ${store.zip_code}`;
}

export function storeCoordinates(store) {
  return store.latitude === null
    ? null
    : `${Number(store.latitude)}, ${Number(store.longitude)}`;
}

// Load-error text for the store pages. A 400 shows the server's own
// explanation of what was wrong with the request.
export function storeLoadMessages(error) {
  return {
    400: error?.message ?? "Check the request and try again.",
    404: "This store does not exist.",
  };
}
