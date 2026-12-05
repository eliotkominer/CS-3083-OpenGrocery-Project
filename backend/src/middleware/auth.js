import { promisify } from "node:util";
import pool from "../db/pool.js";
import { createCsrfToken } from "./csrf.js";

export const SESSION_COOKIE_NAME = "opengrocery.sid";
export const SESSION_COOKIE_OPTIONS = { path: "/", httpOnly: true, sameSite: "lax" };

export async function startSession(req, user) {
  try {
    await promisify(req.session.regenerate).call(req.session);
    req.session.userId = user.user_id;
    req.session.role = user.role;
    req.session.csrfToken = createCsrfToken();
    // shortcut: Express may save the new session again. Keep this save until the store offers one acknowledged write.
    await promisify(req.session.save).call(req.session);
    return req.session.csrfToken;
  } catch (error) {
    if (req.session) {
      await promisify(req.session.destroy).call(req.session).catch((cleanupError) => {
        console.error("Session cleanup failed:", cleanupError.code ?? cleanupError.name);
      });
    }
    throw error;
  }
}

// Shared login checks from docs/shared-technical-contract.md. The session
// stores userId and role; every protected request reloads the user from the
// database so a removed account or changed role takes effect immediately.

export async function requireLogin(req, res, next) {
  const userId = req.session?.userId;

  if (!Number.isInteger(userId)) {
    return res.status(401).json({ error: "Please log in to continue" });
  }

  const { rows } = await pool.query(
    `
      SELECT user_id, name, email, role
      FROM "User"
      WHERE user_id = $1;
    `,
    [userId],
  );

  if (rows.length === 0) {
    req.session.destroy(() => {});
    return res.status(401).json({ error: "Please log in to continue" });
  }

  req.user = rows[0];
  next();
}

export function requireRole(role) {
  return [
    requireLogin,
    (req, res, next) => {
      if (req.user.role !== role) {
        return res.status(403).json({ error: "You do not have permission to do that" });
      }

      next();
    },
  ];
}
