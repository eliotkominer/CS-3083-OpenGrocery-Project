import express from "express";
import pool from "../db/pool.js";

// Public retailer list with branch counts (Part 2 Q13). The store lookup
// uses it as a filter, and the administrator store form as its choices.

const router = express.Router();

router.get("/", async (req, res) => {
  const { rows } = await pool.query(`
    SELECT retailer.retailer_id, retailer.name, COUNT(store.store_id)::int AS store_count
    FROM Retailer AS retailer
    LEFT JOIN Store AS store ON store.retailer_id = retailer.retailer_id
    GROUP BY retailer.retailer_id, retailer.name
    ORDER BY retailer.name, retailer.retailer_id;
  `);

  res.json({ retailers: rows });
});

export default router;
