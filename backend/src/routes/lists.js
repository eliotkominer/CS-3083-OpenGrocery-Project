import express from "express";
import pool from "../db/pool.js";
import withReadSnapshot from "../db/snapshot.js";
import { requireRole } from "../middleware/auth.js";
import { parseId, parseRequiredText } from "../validation.js";
import listItemsRouter from "./listItems.js";

// Shopping lists belong to customers. Every query is scoped to the signed-in
// owner, and another customer's list is reported as not found so its
// existence is not revealed.

const router = express.Router();
const LIST_NOT_FOUND = { error: "Shopping list not found" };
const MAX_LIST_NAME_LENGTH = 100;

router.use(requireRole("customer"));

// Resolves :listId once for every route below, including the item routes.
router.param("listId", (req, res, next, value) => {
  const listId = parseId(value);

  if (listId === null) {
    return res.status(400).json({ error: "Invalid list ID" });
  }

  req.listId = listId;
  next();
});

function parseListName(req, res) {
  const name = parseRequiredText(req.body?.name, MAX_LIST_NAME_LENGTH);

  if (name === null) {
    res.status(400).json({
      error: `List name is required and must be at most ${MAX_LIST_NAME_LENGTH} characters`,
    });
  }

  return name;
}

router.get("/", async (req, res) => {
  const { rows } = await pool.query(
    `
      SELECT sl.list_id, sl.name, to_json(sl.created_at) AS created_at,
        COUNT(item.product_id)::int AS distinct_products,
        COALESCE(SUM(item.quantity), 0)::text AS total_quantity
      FROM ShoppingList AS sl
      LEFT JOIN ShoppingListItem AS item ON item.list_id = sl.list_id
      WHERE sl.user_id = $1
      GROUP BY sl.list_id, sl.name, sl.created_at
      ORDER BY sl.created_at DESC, sl.list_id DESC;
    `,
    [req.user.user_id],
  );

  res.json({ lists: rows });
});

router.post("/", async (req, res) => {
  const name = parseListName(req, res);
  if (name === null) return;

  const { rows } = await pool.query(
    `
      INSERT INTO ShoppingList (user_id, name)
      VALUES ($1, $2)
      RETURNING list_id, name, to_json(created_at) AS created_at,
        0 AS distinct_products, '0' AS total_quantity;
    `,
    [req.user.user_id, name],
  );

  res.status(201).json({ list: rows[0] });
});

// The ownership check and the item read share one snapshot, so a concurrent
// change cannot make them disagree.
router.get("/:listId", async (req, res) => {
  const detail = await withReadSnapshot(async (client) => {
    const listResult = await client.query(
      `
        SELECT list_id, name, to_json(created_at) AS created_at
        FROM ShoppingList
        WHERE list_id = $1 AND user_id = $2;
      `,
      [req.listId, req.user.user_id],
    );

    if (listResult.rows.length === 0) {
      return null;
    }

    const itemResult = await client.query(
      `
        SELECT product.product_id, product.name, product.brand, product.variant,
          product.package_size::text AS package_size, product.unit,
          product.category, item.quantity::text AS quantity
        FROM ShoppingListItem AS item
        JOIN Product AS product ON product.product_id = item.product_id
        WHERE item.list_id = $1
        ORDER BY product.name, product.product_id;
      `,
      [req.listId],
    );

    return { list: listResult.rows[0], items: itemResult.rows };
  });

  if (detail === null) {
    return res.status(404).json(LIST_NOT_FOUND);
  }

  res.json(detail);
});

router.patch("/:listId", async (req, res) => {
  const name = parseListName(req, res);
  if (name === null) return;

  const { rows } = await pool.query(
    `
      UPDATE ShoppingList
      SET name = $3
      WHERE list_id = $1 AND user_id = $2
      RETURNING list_id, name, to_json(created_at) AS created_at;
    `,
    [req.listId, req.user.user_id, name],
  );

  if (rows.length === 0) {
    return res.status(404).json(LIST_NOT_FOUND);
  }

  res.json({ list: rows[0] });
});

// The list's items are removed by ON DELETE CASCADE (04_part3_schema_changes.sql).
router.delete("/:listId", async (req, res) => {
  const { rowCount } = await pool.query(
    `
      DELETE FROM ShoppingList
      WHERE list_id = $1 AND user_id = $2;
    `,
    [req.listId, req.user.user_id],
  );

  if (rowCount === 0) {
    return res.status(404).json(LIST_NOT_FOUND);
  }

  res.status(204).end();
});

// Total cost of the whole list at each store, using each store's latest
// observation per product. A store is complete only when it has a price for
// every item; incomplete stores get no total and list what is missing. All
// three reads share one snapshot so the item count always matches the totals.
router.get("/:listId/compare", async (req, res) => {
  const comparison = await withReadSnapshot(async (client) => {
    const listResult = await client.query(
      `
        SELECT list_id, name
        FROM ShoppingList
        WHERE list_id = $1 AND user_id = $2;
      `,
      [req.listId, req.user.user_id],
    );

    if (listResult.rows.length === 0) {
      return null;
    }

    const { rows: stores } = await client.query(
      `
        WITH list_items AS (
          SELECT item.product_id, item.quantity, product.name, product.variant
          FROM ShoppingListItem AS item
          JOIN Product AS product ON product.product_id = item.product_id
          WHERE item.list_id = $1
        ), ranked_prices AS (
          SELECT store_id, product_id, price,
            ROW_NUMBER() OVER (
              PARTITION BY store_id, product_id
              ORDER BY observed_at DESC, price_record_id DESC
            ) AS observation_rank
          FROM PriceRecord
          WHERE product_id IN (SELECT product_id FROM list_items)
        ), latest_prices AS (
          SELECT store_id, product_id, price
          FROM ranked_prices
          WHERE observation_rank = 1
        ), store_coverage AS (
          SELECT store.store_id, retailer.name AS retailer_name,
            store.branch_name, store.street, store.city, store.state,
            store.zip_code,
            COUNT(latest.price)::int AS priced_items,
            COUNT(*)::int AS item_count,
            SUM(list_items.quantity * latest.price) AS priced_total,
            COALESCE(
              json_agg(
                json_build_object(
                  'product_id', list_items.product_id,
                  'name', list_items.name,
                  'variant', list_items.variant
                )
                ORDER BY list_items.name, list_items.product_id
              ) FILTER (WHERE latest.price IS NULL),
              '[]'
            ) AS missing_items
          FROM Store AS store
          JOIN Retailer AS retailer ON retailer.retailer_id = store.retailer_id
          CROSS JOIN list_items
          LEFT JOIN latest_prices AS latest
            ON latest.store_id = store.store_id
            AND latest.product_id = list_items.product_id
          GROUP BY store.store_id, retailer.name
        )
        SELECT store_id, retailer_name, branch_name, street, city, state, zip_code,
          priced_items,
          priced_items = item_count AS complete,
          CASE
            WHEN priced_items = item_count THEN ROUND(priced_total, 2)::text
          END AS total,
          missing_items
        FROM store_coverage
        ORDER BY complete DESC,
          CASE WHEN priced_items = item_count THEN priced_total END ASC,
          priced_items DESC, store_id ASC;
      `,
      [req.listId],
    );

    const { rows: countRows } = await client.query(
      `SELECT COUNT(*)::int AS item_count FROM ShoppingListItem WHERE list_id = $1;`,
      [req.listId],
    );

    return {
      list: listResult.rows[0],
      item_count: countRows[0].item_count,
      stores,
    };
  });

  if (comparison === null) {
    return res.status(404).json(LIST_NOT_FOUND);
  }

  res.json(comparison);
});

router.use("/:listId/items", listItemsRouter);

export default router;
