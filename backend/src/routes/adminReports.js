import express from "express";
import withReadSnapshot from "../db/snapshot.js";
import { requireRole } from "../middleware/auth.js";
import { parseDate } from "../validation.js";

// Administrator reports and statistics (UC15). Builds on Part 2 queries
// Q13 (stores per retailer), Q14 (average current prices), and Q16 (products
// per category), plus monthly price-observation activity for a date range.

const router = express.Router();

router.use(requireRole("admin"));

function parseRange(query) {
  const { from, to } = query;
  const range = { from: null, to: null };

  for (const [key, value] of Object.entries({ from, to })) {
    if (value === undefined || value === "") continue;

    const date = parseDate(value);
    if (date === null) {
      return { error: `"${key}" must be a date written as YYYY-MM-DD` };
    }
    range[key] = date;
  }

  if (range.from && range.to && range.from > range.to) {
    return { error: '"from" must be on or before "to"' };
  }

  return { range };
}

router.get("/", async (req, res) => {
  const { range, error } = parseRange(req.query);

  if (error) {
    return res.status(400).json({ error });
  }

  const [totals, storesByRetailer, productsByCategory, currentPrices, monthly] =
    // One read snapshot, so the totals always agree with the breakdowns.
    await withReadSnapshot((client) => Promise.all([
      client.query(`
        SELECT
          (SELECT COUNT(*) FROM Retailer)::int AS retailers,
          (SELECT COUNT(*) FROM Store)::int AS stores,
          (SELECT COUNT(*) FROM Product)::int AS products,
          (SELECT COUNT(*) FROM "User" WHERE role = 'customer')::int AS customers,
          (SELECT COUNT(*) FROM ShoppingList)::int AS shopping_lists,
          (SELECT COUNT(*) FROM PriceRecord)::int AS price_records;
      `),
      client.query(`
        SELECT retailer.retailer_id, retailer.name AS retailer_name,
          COUNT(store.store_id)::int AS store_count
        FROM Retailer AS retailer
        LEFT JOIN Store AS store ON store.retailer_id = retailer.retailer_id
        GROUP BY retailer.retailer_id, retailer.name
        ORDER BY store_count DESC, retailer.name;
      `),
      client.query(`
        SELECT category, COUNT(*)::int AS product_count
        FROM Product
        GROUP BY category
        ORDER BY product_count DESC, category;
      `),
      client.query(`
        WITH ranked_prices AS (
          SELECT store_id, product_id, price,
            ROW_NUMBER() OVER (
              PARTITION BY store_id, product_id
              ORDER BY observed_at DESC, price_record_id DESC
            ) AS observation_rank
          FROM PriceRecord
        )
        SELECT product.product_id, product.name, product.brand, product.variant,
          product.package_size::text AS package_size, product.unit,
          COUNT(ranked.price)::int AS stores_with_price,
          ROUND(AVG(ranked.price), 2)::text AS average_price,
          MIN(ranked.price)::text AS lowest_price,
          MAX(ranked.price)::text AS highest_price
        FROM Product AS product
        LEFT JOIN ranked_prices AS ranked
          ON ranked.product_id = product.product_id AND ranked.observation_rank = 1
        GROUP BY product.product_id
        ORDER BY product.name, product.product_id;
      `),
      client.query(
        `
          SELECT to_char(date_trunc('month', observed_at), 'YYYY-MM') AS month,
            COUNT(*)::int AS observation_count
          FROM PriceRecord
          WHERE ($1::date IS NULL OR observed_at >= $1::date)
            AND ($2::date IS NULL OR observed_at < $2::date + 1)
          GROUP BY 1
          ORDER BY 1;
        `,
        [range.from, range.to],
      ),
    ]));

  res.json({
    totals: totals.rows[0],
    stores_by_retailer: storesByRetailer.rows,
    products_by_category: productsByCategory.rows,
    current_prices: currentPrices.rows,
    observations_by_month: monthly.rows,
    range,
  });
});

export default router;
