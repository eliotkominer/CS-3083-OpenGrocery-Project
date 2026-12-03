import pool from "../db/pool.js";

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
