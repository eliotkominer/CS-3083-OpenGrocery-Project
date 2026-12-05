import { randomBytes, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import pool from "../db/pool.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const PRE_AUTH_ROUTE = /^\/auth\/(?:login|register)\/?$/i;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const ANONYMOUS_MAX_AGE = 10 * 60 * 1000;

function isToken(value) {
  return typeof value === "string" && value.length === 43 && TOKEN_PATTERN.test(value);
}

export function createCsrfToken() {
  return randomBytes(32).toString("base64url");
}

export function requireCsrf(req, res, next) {
  if (SAFE_METHODS.has(req.method)) return next();
  if (!PRE_AUTH_ROUTE.test(req.path) && !Number.isInteger(req.session?.userId)) {
    return res.status(401).json({ error: "Please log in to continue" });
  }

  const supplied = req.headersDistinct["x-csrf-token"];
  const expected = req.session?.csrfToken;
  if (supplied?.length !== 1 || !isToken(supplied[0]) || !isToken(expected) ||
      !timingSafeEqual(Buffer.from(supplied[0]), Buffer.from(expected))) {
    return res.status(403).json({ error: "Your session could not be verified. Please try again.", code: "CSRF_INVALID" });
  }
  return next();
}

export async function sessionCsrfToken(req) {
  if (isToken(req.session.csrfToken)) return req.session.csrfToken;
  const token = createCsrfToken();

  if (Number.isInteger(req.session.userId)) {
    // Backfill old authenticated sessions without touching their saved expiry or cookie.
    const { rows } = await pool.query(
      `UPDATE "session"
       SET sess = jsonb_set(sess::jsonb, '{csrfToken}', to_jsonb(COALESCE(sess->>'csrfToken', $2::text)))::json
       WHERE sid = $1 AND expire >= CURRENT_TIMESTAMP
       RETURNING sess->>'csrfToken' AS token`,
      [req.sessionID, token],
    );
    return rows[0]?.token;
  }

  req.session.cookie.maxAge = ANONYMOUS_MAX_AGE;
  req.session.csrfToken = token;
  try {
    await promisify(req.session.save).call(req.session);
  } catch (error) {
    req.session.destroy(() => {});
    throw error;
  }
  return token;
}
