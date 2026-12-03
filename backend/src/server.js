import "dotenv/config";
import express from "express";
import session from "express-session";
import pool from "./db/pool.js";
import productsRouter from "./routes/products.js";
import listsRouter from "./routes/lists.js";
import adminReportsRouter from "./routes/adminReports.js";
import devSessionRouter from "./routes/devSession.js";

const app = express();
const port = Number(process.env.PORT) || 3001;

if (!process.env.SESSION_SECRET) {
  console.error("SESSION_SECRET is not set. Add it to backend/.env (see .env.example).");
  process.exit(1);
}

app.use(express.json());
app.use(
  session({
    name: "opengrocery.sid",
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: "lax" },
  }),
);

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

if (process.env.ENABLE_DEV_LOGIN === "true" && process.env.NODE_ENV !== "production") {
  app.use("/api/dev/login", devSessionRouter);
  console.warn("Development login is enabled at /api/dev/login/:userId");
}

app.use("/api", (req, res) => {
  res.status(404).json({ error: "Not found" });
});

// Mount API routes above these handlers.
app.use("/api", (error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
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

  console.error("Unhandled API error:", error);
  res.status(500).json({ error: "Unexpected server error" });
});

app.listen(port, () => {
  console.log(`Example app listening on port ${port}`);
});
