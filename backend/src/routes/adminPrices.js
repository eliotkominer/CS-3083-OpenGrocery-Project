import express from "express";
import pool from "../db/pool.js";
import withReadSnapshot from "../db/snapshot.js";
import { requireRole } from "../middleware/auth.js";
import { parseDate, parseId, parseNonnegativeDecimal } from "../validation.js";

const router = express.Router();

router.use(requireRole("admin"));

function validObservationTime(value) {
  if (typeof value !== "string") return false;

  const match = /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,6})?)?$/.exec(value);
  return match !== null && !match[1].startsWith("0000-") && parseDate(match[1]) !== null;
}

router.get("/", async (req, res) => {
  const { observations, productsWithoutPrices } = await withReadSnapshot(async (client) => {
    const observations = await client.query(`
      SELECT pr.price_record_id, pr.product_id, product.name AS product_name,
        product.brand, product.variant, product.package_size, product.unit,
        store.store_id, retailer.name AS retailer_name, store.branch_name,
        store.street, store.city, store.state, store.zip_code,
        pr.price, to_json(pr.observed_at) AS observed_at, u.name AS submitted_by
      FROM PriceRecord AS pr
      JOIN Product AS product ON product.product_id = pr.product_id
      JOIN Store AS store ON store.store_id = pr.store_id
      JOIN Retailer AS retailer ON retailer.retailer_id = store.retailer_id
      LEFT JOIN "User" AS u ON u.user_id = pr.user_id
      ORDER BY pr.observed_at DESC, pr.price_record_id DESC;
    `);
    const productsWithoutPrices = await client.query(`
      SELECT product.product_id, product.name, product.brand, product.variant,
        product.package_size, product.unit, product.category
      FROM Product AS product
      WHERE NOT EXISTS (
        SELECT 1 FROM PriceRecord AS pr WHERE pr.product_id = product.product_id
      )
      ORDER BY product.product_id;
    `);
    return { observations: observations.rows, productsWithoutPrices: productsWithoutPrices.rows };
  });

  const attributed = [];
  const unattributed = [];
  for (const observation of observations) {
    if (observation.submitted_by === null) unattributed.push(observation);
    else attributed.push(observation);
  }

  res.set("Cache-Control", "no-store");
  res.json({ attributed, unattributed, products_without_prices: productsWithoutPrices });
});

router.post("/", async (req, res) => {
  if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
    return res.status(400).json({ error: "Provide price details as a JSON object" });
  }

  const productId = parseId(req.body.product_id);
  const storeId = parseId(req.body.store_id);
  const price = parseNonnegativeDecimal(req.body.price);
  const observedAt = req.body.observed_at;

  if (productId === null) return res.status(400).json({ error: "Choose a valid product" });
  if (storeId === null) return res.status(400).json({ error: "Choose a valid store" });
  if (price === null) {
    return res.status(400).json({ error: "Price must be between 0 and 99999999.99 with at most two decimal places" });
  }
  if (observedAt !== undefined && !validObservationTime(observedAt)) {
    return res.status(400).json({ error: "Use a valid observation date and time without a time zone" });
  }

  // Without a time, the column default records the current database time.
  // With one, the same INSERT refuses a time in the future: comparisons use
  // each store's latest price, so a mistyped year would otherwise hide every
  // later observation. A few minutes of grace absorbs clock differences.
  const parameters = [productId, storeId, req.user.user_id, price];
  const source = observedAt === undefined
    ? "VALUES ($1, $2, $3, $4, DEFAULT)"
    : "SELECT $1, $2, $3, $4, $5::timestamp WHERE $5::timestamp <= LOCALTIMESTAMP + INTERVAL '5 minutes'";
  if (observedAt !== undefined) parameters.push(observedAt);

  try {
    const { rows } = await pool.query(`
      INSERT INTO PriceRecord (product_id, store_id, user_id, price, observed_at)
      ${source}
      RETURNING price_record_id, product_id, store_id, user_id, price,
        to_json(observed_at) AS observed_at;
    `, parameters);
    if (rows.length === 0) {
      return res.status(400).json({ error: "Observation time cannot be in the future" });
    }
    res.status(201).json(rows[0]);
  } catch (error) {
    if (error.code === "23503" && error.constraint === "pricerecord_product_id_fkey") {
      return res.status(404).json({ error: "Product not found" });
    }
    if (error.code === "23503" && error.constraint === "pricerecord_store_id_fkey") {
      return res.status(404).json({ error: "Store not found" });
    }
    throw error;
  }
});

export default router;
