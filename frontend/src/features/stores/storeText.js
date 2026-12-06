// A store's display name keeps its ID, because a retailer can have several
// branches, some without a branch name.
export function storeName(store) {
  return store.branch_name
    ? `${store.retailer_name} — ${store.branch_name}`
    : store.retailer_name;
}

export function storeAddress(store) {
  return `${store.street}, ${store.city}, ${store.state} ${store.zip_code}`;
}

export const STORE_LOAD_MESSAGES = {
  400: "Check the filters: the state must be a two-letter code, such as NY.",
  404: "This store does not exist.",
};
