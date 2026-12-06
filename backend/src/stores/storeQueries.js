// Store columns shared by the public lookup and the administrator routes.
// Coordinates and IDs keep PostgreSQL's exact text form.
export const STORE_COLUMNS = `
  store.store_id, store.retailer_id, retailer.name AS retailer_name,
  store.branch_name, store.street, store.city, store.state, store.zip_code,
  store.latitude::text AS latitude, store.longitude::text AS longitude
`;

export const STORE_NOT_FOUND = { error: "Store not found" };

// Reads one store with its retailer, using the given client or pool.
export async function findStore(db, storeId) {
  const { rows } = await db.query(
    `
      SELECT ${STORE_COLUMNS}
      FROM Store AS store
      JOIN Retailer AS retailer ON retailer.retailer_id = store.retailer_id
      WHERE store.store_id = $1;
    `,
    [storeId],
  );

  return rows[0] ?? null;
}
