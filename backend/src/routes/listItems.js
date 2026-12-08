import express from "express";
import pool from "../db/pool.js";
import { parseId, parseQuantity } from "../validation.js";

// Items on one shopping list. Mounted under /api/lists/:listId/items, which
// has already required a customer session and validated req.listId. Each
// write checks list ownership in the same statement that changes the item.

const router = express.Router({ mergeParams: true });

const QUANTITY_ERROR = {
  error: "Quantity must be a positive number with at most two decimal places",
};

const ITEM_COLUMNS = `
  product.product_id, product.name, product.brand, product.variant,
  product.package_size::text AS package_size, product.unit, product.category,
  item.quantity::text AS quantity
`;

router.param("productId", (req, res, next, value) => {
  const productId = parseId(value);

  if (productId === null) {
    return res.status(400).json({ error: "Invalid product ID" });
  }

  req.productId = productId;
  next();
});

router.post("/", async (req, res) => {
  const productId = parseId(req.body?.product_id);
  const quantity = parseQuantity(req.body?.quantity);

  if (productId === null) {
    return res.status(400).json({ error: "Choose a valid product" });
  }
  if (quantity === null) {
    return res.status(400).json(QUANTITY_ERROR);
  }

  try {
    const { rows } = await pool.query(
      `
        WITH inserted AS (
          INSERT INTO ShoppingListItem (list_id, product_id, quantity)
          SELECT list_id, $3, $4
          FROM ShoppingList
          WHERE list_id = $1 AND user_id = $2
          RETURNING list_id, product_id, quantity
        )
        SELECT ${ITEM_COLUMNS}
        FROM inserted AS item
        JOIN Product AS product ON product.product_id = item.product_id;
      `,
      [req.listId, req.user.user_id, productId, quantity],
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: "Shopping list not found" });
    }

    res.status(201).json({ item: rows[0] });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        error: "That product is already on this list. Change its quantity instead.",
      });
    }
    // The list can be deleted between the ownership check and the insert.
    if (error.code === "23503" && error.constraint === "shoppinglistitem_list_id_fkey") {
      return res.status(404).json({ error: "Shopping list not found" });
    }
    if (error.code === "23503") {
      return res.status(404).json({ error: "Product not found" });
    }
    throw error;
  }
});

router.patch("/:productId", async (req, res) => {
  const quantity = parseQuantity(req.body?.quantity);

  if (quantity === null) {
    return res.status(400).json(QUANTITY_ERROR);
  }

  const { rows } = await pool.query(
    `
      WITH updated AS (
        UPDATE ShoppingListItem AS item
        SET quantity = $4
        FROM ShoppingList AS sl
        WHERE item.list_id = $1 AND item.product_id = $3
          AND sl.list_id = item.list_id AND sl.user_id = $2
        RETURNING item.list_id, item.product_id, item.quantity
      )
      SELECT ${ITEM_COLUMNS}
      FROM updated AS item
      JOIN Product AS product ON product.product_id = item.product_id;
    `,
    [req.listId, req.user.user_id, req.productId, quantity],
  );

  if (rows.length === 0) {
    return res.status(404).json({ error: "That product is not on this list" });
  }

  res.json({ item: rows[0] });
});

router.delete("/:productId", async (req, res) => {
  const { rowCount } = await pool.query(
    `
      DELETE FROM ShoppingListItem AS item
      USING ShoppingList AS sl
      WHERE item.list_id = $1 AND item.product_id = $3
        AND sl.list_id = item.list_id AND sl.user_id = $2;
    `,
    [req.listId, req.user.user_id, req.productId],
  );

  if (rowCount === 0) {
    return res.status(404).json({ error: "That product is not on this list" });
  }

  res.status(204).end();
});

export default router;
