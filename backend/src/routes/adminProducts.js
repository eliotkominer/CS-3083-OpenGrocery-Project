import express from "express";
import pool from "../db/pool.js";
import { requireRole } from "../middleware/auth.js";
import { parseId, parseQuantity } from "../validation.js";

const router = express.Router();
const PRODUCT_COLUMNS = "product_id, name, brand, variant, package_size, unit, category";
const textFields = {
  name: { label: "Name", maxLength: 100 },
  brand: { label: "Brand", maxLength: 100, optional: true },
  variant: { label: "Variant", maxLength: 100, optional: true },
  unit: { label: "Unit", maxLength: 20 },
  category: { label: "Category", maxLength: 100 },
};

router.use(requireRole("admin"));

function parseProduct(body, partial = false) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Provide product details as a JSON object" };
  }

  const product = {};
  for (const [field, { label, maxLength, optional }] of Object.entries(textFields)) {
    if (partial && !Object.hasOwn(body, field)) continue;

    const input = body[field];
    const value = typeof input === "string" ? input.trim() : input;
    if (optional && (value == null || value === "")) {
      product[field] = null;
    } else if (typeof value !== "string" || !value || value.includes("\0")
        || !value.isWellFormed() || [...value].length > maxLength) {
      return { error: optional
        ? `${label} must be text with at most ${maxLength} characters`
        : `${label} is required and must be text with at most ${maxLength} characters` };
    } else {
      product[field] = value;
    }
  }

  if (!partial || Object.hasOwn(body, "package_size")) {
    const size = parseQuantity(body.package_size);
    if (size === null) {
      return { error: "Package size must be between 0.01 and 99999999.99 with at most two decimal places" };
    }
    product.package_size = size;
  }

  return Object.keys(product).length > 0 ? { product } : { error: "Provide at least one product field" };
}

router.post("/", async (req, res) => {
  const { product, error } = parseProduct(req.body);
  if (error) return res.status(400).json({ error });

  const { rows } = await pool.query(`
    INSERT INTO Product (name, brand, variant, package_size, unit, category)
    VALUES ($1, $2, $3, $4, $5, $6)
    RETURNING ${PRODUCT_COLUMNS};
  `, [product.name, product.brand, product.variant, product.package_size, product.unit, product.category]);
  res.status(201).json(rows[0]);
});

router.patch("/:productId", async (req, res) => {
  const productId = parseId(req.params.productId);
  if (productId === null) return res.status(400).json({ error: "Invalid product ID" });

  const { product, error } = parseProduct(req.body, true);
  if (error) return res.status(400).json({ error });

  const { rows } = await pool.query(`
    UPDATE Product
    SET name = COALESCE($2, name),
      brand = CASE WHEN $8 THEN $3 ELSE brand END,
      variant = CASE WHEN $9 THEN $4 ELSE variant END,
      package_size = COALESCE($5, package_size),
      unit = COALESCE($6, unit),
      category = COALESCE($7, category)
    WHERE product_id = $1
    RETURNING ${PRODUCT_COLUMNS};
  `, [productId, product.name, product.brand, product.variant, product.package_size,
    product.unit, product.category, Object.hasOwn(product, "brand"), Object.hasOwn(product, "variant")]);

  if (rows.length === 0) return res.status(404).json({ error: "Product not found" });
  res.json(rows[0]);
});

export default router;
