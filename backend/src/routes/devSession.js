import express from "express";
import pool from "../db/pool.js";
import { parseId } from "../validation.js";

// Development-only stand-in for the login routes. It starts a real session
// for an existing user so features behind requireLogin can be exercised
// before /api/auth exists. Mounted only when ENABLE_DEV_LOGIN=true outside
// production, and answers only requests from this machine (the Vite dev
// proxy connects from localhost). Remove it once the login routes are merged.

const router = express.Router();
const LOOPBACK_ADDRESSES = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

router.use((req, res, next) => {
  if (!LOOPBACK_ADDRESSES.has(req.socket.remoteAddress)) {
    return res.status(404).json({ error: "Not found" });
  }

  next();
});

router.get("/:userId", async (req, res) => {
  const userId = parseId(req.params.userId);

  if (userId === null) {
    return res.status(400).json({ error: "Invalid user ID" });
  }

  const { rows } = await pool.query(
    `SELECT user_id, role FROM "User" WHERE user_id = $1;`,
    [userId],
  );

  if (rows.length === 0) {
    return res.status(404).json({ error: "User not found" });
  }

  req.session.regenerate((error) => {
    if (error) {
      console.error("Development session failed:", error);
      return res.status(500).json({ error: "Unable to start session" });
    }

    req.session.userId = rows[0].user_id;
    req.session.role = rows[0].role;
    res.redirect(rows[0].role === "admin" ? "/admin/reports" : "/lists");
  });
});

export default router;
