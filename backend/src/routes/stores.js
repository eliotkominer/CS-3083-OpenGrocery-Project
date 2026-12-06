import express from "express";
import pool from "../db/pool.js";
import { STORE_COLUMNS, STORE_NOT_FOUND } from "../stores/storeQueries.js";
import { parseId, parseOptionalText, parseStateCode } from "../validation.js";

// Public store lookup (UC04). Builds on Part 2 Q01 (retailers and their
// stores) and Q18 (stores in a city and state). Every filter is optional.

const router = express.Router();
const MAX_FILTER_LENGTH = 100;

function readFilter(query, name) {
  const value = query[name];
  if (value !== undefined && typeof value !== "string") return undefined;
  return parseOptionalText(value, MAX_FILTER_LENGTH);
}

function parseFilters(query) {
  const search = readFilter(query, "search");
  const city = readFilter(query, "city");
  const state = readFilter(query, "state");
  const retailer = readFilter(query, "retailer_id");

  if (search === undefined || city === undefined || state === undefined || retailer === undefined) {
    return { error: "Each filter must be a single value of at most 100 characters" };
  }

  const filters = { search: search ?? "", city, state: null, retailerId: null };

  if (state !== null) {
    filters.state = parseStateCode(state);
    if (filters.state === null) return { error: "State must be a two-letter code, such as NY" };
  }

  if (retailer !== null) {
    filters.retailerId = parseId(retailer);
    if (filters.retailerId === null) return { error: "Invalid retailer ID" };
  }

  return { filters };
}

router.get("/", async (req, res) => {
  const { filters, error } = parseFilters(req.query);

  if (error) {
    return res.status(400).json({ error });
  }

  const { rows } = await pool.query(
    `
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
    `,
    [filters.search, filters.city, filters.state, filters.retailerId],
  );

  res.json({ stores: rows });
});

// One store with the latest price of each product observed there.
router.get("/:storeId", async (req, res) => {
  const storeId = parseId(req.params.storeId);

  if (storeId === null) {
    return res.status(400).json({ error: "Invalid store ID" });
  }

  const { rows } = await pool.query(
    `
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
    `,
    [storeId],
  );

  if (rows.length === 0) {
    return res.status(404).json(STORE_NOT_FOUND);
  }

  const prices = rows[0].product_id === null ? [] : rows.map(({ store, ...price }) => price);
  res.json({ store: rows[0].store, prices });
});

export default router;
