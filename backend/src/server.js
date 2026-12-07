import "dotenv/config";
import connectPgSimple from "connect-pg-simple";
import express from "express";
import session from "express-session";
import pool from "./db/pool.js";
import productsRouter from "./routes/products.js";
import listsRouter from "./routes/lists.js";
import adminPricesRouter from "./routes/adminPrices.js";
import adminProductsRouter from "./routes/adminProducts.js";
import adminReportsRouter from "./routes/adminReports.js";
import adminStoresRouter from "./routes/adminStores.js";
import retailersRouter from "./routes/retailers.js";
import storesRouter from "./routes/stores.js";
import authRouter from "./routes/auth.js";
import { SESSION_COOKIE_NAME, SESSION_COOKIE_OPTIONS } from "./middleware/auth.js";
import { requireCsrf } from "./middleware/csrf.js";

const app = express();
const port = Number(process.env.PORT) || 3001;
const PgSessionStore = connectPgSimple(session);
const exactNumberFields = new Set([
  "price", "package_size", "product_id", "store_id", "retailer_id", "latitude", "longitude",
]);
const adminJson = express.json({
  reviver(key, value, context) {
    // Validate the original digits before a rounded JavaScript number can conceal invalid precision.
    if (typeof value === "number" && exactNumberFields.has(key)) {
      return context?.source ?? null;
    }
    return value;
  },
});

if (!process.env.SESSION_SECRET) {
  console.error("SESSION_SECRET is not set. Add it to backend/.env (see .env.example).");
  process.exit(1);
}

if (process.env.TRUST_PROXY) {
  app.set("trust proxy", process.env.TRUST_PROXY);
}

app.use(
  session({
    name: SESSION_COOKIE_NAME,
    secret: process.env.SESSION_SECRET,
    store: new PgSessionStore({
      pool,
      disableTouch: true,
      errorLog: (message, error) => console.error(message, error.code ?? error.name),
    }),
    resave: false,
    rolling: false,
    saveUninitialized: false,
    cookie: { ...SESSION_COOKIE_OPTIONS, secure: "auto", maxAge: 30 * 24 * 60 * 60 * 1000 },
  }),
);
app.use("/api", requireCsrf);
app.use("/api/admin/prices", adminJson, adminPricesRouter);
app.use("/api/admin/products", adminJson, adminProductsRouter);
app.use("/api/admin/stores", adminJson, adminStoresRouter);
app.use(express.json());

app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

app.get("/api/health/db", async (req, res) => {
  try {
    await pool.query("SELECT 1;");

    res.json({ status: "ok" });
  } catch (error) {
    console.error("Database query failed:", error);
    res.status(503).json({ status: "unavailable" });
  }
});

app.use("/api/products", productsRouter);
app.use("/api/lists", listsRouter);
app.use("/api/admin/reports", adminReportsRouter);
app.use("/api/retailers", retailersRouter);
app.use("/api/stores", storesRouter);
app.use("/api/auth", authRouter);

app.use("/api", (req, res) => {
  res.status(404).json({ error: "Not found" });
});

// Mount API routes above these handlers.
app.use("/api", (error, req, res, next) => {
  if (res.headersSent) {
    console.error("API request failed after headers were sent:", error.code ?? error.name);
    return next(new Error("Unexpected server error"));
  }

  if (error instanceof URIError && error.status === 400) {
    return res.status(400).json({ error: "Malformed request URL" });
  }

  if (error.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Malformed JSON body" });
  }

  if (error.type === "entity.too.large") {
    return res.status(413).json({ error: "Request body is too large" });
  }

  console.error("Unhandled API error:", error.code ?? error.name);
  res.status(500).json({ error: "Unexpected server error" });
});

app.listen(port, () => {
  console.log(`Example app listening on port ${port}`);
});
