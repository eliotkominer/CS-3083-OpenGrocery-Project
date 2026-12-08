// SQL shared by the public store lookup and the administrator routes.
// Coordinates keep PostgreSQL's exact decimal text.

export const STORE_NOT_FOUND = { error: "Store not found" };

const STORE_COLUMNS = `
  store.store_id, store.retailer_id, retailer.name AS retailer_name,
  store.branch_name, store.street, store.city, store.state, store.zip_code,
  store.latitude::text AS latitude, store.longitude::text AS longitude
`;

// The stores matching the optional filters, with how many products have a
// recorded price at each. An empty search and NULL filters match everything.
export const SEARCH_STORES = `
  SELECT ${STORE_COLUMNS},
    (SELECT COUNT(DISTINCT price.product_id)::int
     FROM PriceRecord AS price
     WHERE price.store_id = store.store_id) AS priced_products
  FROM Store AS store
  JOIN Retailer AS retailer ON retailer.retailer_id = store.retailer_id
  WHERE ($1::text = ''
      OR strpos(lower(retailer.name), lower($1)) > 0
      OR strpos(lower(coalesce(store.branch_name, '')), lower($1)) > 0
      OR strpos(lower(store.street), lower($1)) > 0
      OR strpos(lower(store.city), lower($1)) > 0
      OR strpos(store.zip_code, $1) > 0)
    AND ($2::text IS NULL OR lower(store.city) = lower($2))
    AND ($3::text IS NULL OR store.state = $3)
    AND ($4::int IS NULL OR store.retailer_id = $4)
  ORDER BY retailer.name, store.store_id;
`;

// One store with the latest price of each product observed there. Returns
// one row with NULL product fields when nothing has been priced, and no row
// for an unknown store.
export const STORE_WITH_LATEST_PRICES = `
  WITH ranked AS (
    SELECT price_record_id, product_id, price, observed_at,
      ROW_NUMBER() OVER (
        PARTITION BY product_id
        ORDER BY observed_at DESC, price_record_id DESC
      ) AS observation_rank
    FROM PriceRecord
    WHERE store_id = $1
  )
  SELECT row_to_json(store_row) AS store,
    product.product_id, product.name, product.brand, product.variant,
    product.package_size::text AS package_size, product.unit, product.category,
    ranked.price::text AS price, to_json(ranked.observed_at) AS observed_at
  FROM (
    SELECT ${STORE_COLUMNS}
    FROM Store AS store
    JOIN Retailer AS retailer ON retailer.retailer_id = store.retailer_id
    WHERE store.store_id = $1
  ) AS store_row
  LEFT JOIN ranked ON ranked.observation_rank = 1
  LEFT JOIN Product AS product ON product.product_id = ranked.product_id
  ORDER BY product.category, product.name, product.product_id;
`;

// Price history and its latest record from the same database snapshot.
export const STORE_PRODUCT_HISTORY = `
  WITH observations AS (
    SELECT price_record_id, observed_at, price,
      json_build_object('price_record_id', price_record_id, 'observed_at', observed_at, 'price', price::text) AS entry
    FROM PriceRecord
    WHERE store_id = $1 AND product_id = $2
  )
  SELECT
    (SELECT row_to_json(branch)
      FROM (SELECT ${STORE_COLUMNS} FROM Store AS store
            JOIN Retailer AS retailer ON retailer.retailer_id = store.retailer_id
            WHERE store.store_id = $1) AS branch) AS store,
    (SELECT row_to_json(package)
      FROM (SELECT product_id, name, brand, variant, package_size::text AS package_size, unit, category
            FROM Product WHERE product_id = $2) AS package) AS product,
    COALESCE(json_agg(entry ORDER BY observed_at ASC, price_record_id ASC), '[]'::json) AS observations,
    (SELECT entry FROM observations ORDER BY observed_at DESC, price_record_id DESC LIMIT 1) AS latest,
    json_build_object('count', count(*)::int, 'lowest', min(price)::text, 'highest', max(price)::text) AS stats
  FROM observations;
`;


// Adds a store and returns it with its retailer name, in one statement.
export const INSERT_STORE = `
  WITH saved AS (
    INSERT INTO Store (retailer_id, branch_name, street, city, state, zip_code, latitude, longitude)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    RETURNING *
  )
  SELECT ${STORE_COLUMNS}
  FROM saved AS store
  JOIN Retailer AS retailer ON retailer.retailer_id = store.retailer_id;
`;

// Replaces every editable field of store $9. Returns no row for an unknown store.
export const UPDATE_STORE = `
  WITH saved AS (
    UPDATE Store
    SET retailer_id = $1, branch_name = $2, street = $3, city = $4,
      state = $5, zip_code = $6, latitude = $7, longitude = $8
    WHERE store_id = $9
    RETURNING *
  )
  SELECT ${STORE_COLUMNS}
  FROM saved AS store
  JOIN Retailer AS retailer ON retailer.retailer_id = store.retailer_id;
`;

export function storeValues(store) {
  return [
    store.retailerId, store.branchName, store.street, store.city,
    store.state, store.zipCode, store.latitude, store.longitude,
  ];
}
