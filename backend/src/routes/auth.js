import { randomBytes } from "node:crypto";
import { promisify } from "node:util";
import bcrypt from "bcryptjs";
import express from "express";
import pool from "../db/pool.js";
import { requireLogin, SESSION_COOKIE_NAME, SESSION_COOKIE_OPTIONS, startSession } from "../middleware/auth.js";
import { sessionCsrfToken } from "../middleware/csrf.js";
import { BCRYPT_COST, MAX_PASSWORD_BYTES, newPasswordError } from "../passwords.js";
import { parseEmail, parseRequiredText } from "../validation.js";

const router = express.Router();
const BCRYPT_HASH_PATTERN = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;
// Missing and unusable accounts still perform one bcrypt comparison at the usual cost.
const fallbackHash = await bcrypt.hash(randomBytes(32).toString("hex"), BCRYPT_COST);

router.use((_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

router.get("/csrf", async (req, res) => {
  const csrfToken = await sessionCsrfToken(req);
  if (!csrfToken) return res.status(401).json({ error: "Please log in to continue" });
  return res.json({ csrfToken, authenticated: Number.isInteger(req.session.userId) });
});

router.post("/register", async (req, res) => {
  const body = req.body ?? {};
  if (Object.hasOwn(body, "role")) {
    return res.status(400).json({ error: "Registration cannot specify a role" });
  }

  const name = parseRequiredText(body.name, 100);
  if (name === null) {
    return res.status(400).json({ error: "Enter a name of up to 100 characters" });
  }

  const email = parseEmail(body.email);
  if (email === null) {
    return res.status(400).json({ error: "Enter a valid email address of up to 150 characters" });
  }

  const { password } = body;
  const passwordError = newPasswordError(password);
  if (passwordError) {
    return res.status(400).json({ error: passwordError });
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  const { rows: [user] } = await pool.query(
    `
      INSERT INTO "User" (name, email, password_hash, role)
      VALUES ($1, $2, $3, 'customer')
      ON CONFLICT (email) DO NOTHING
      RETURNING user_id, name, email, role;
    `,
    [name, email, passwordHash],
  ).catch((error) => {
    throw new Error(`Customer insert failed (${error.code ?? error.name})`);
  });
  if (!user) {
    return res.status(409).json({ error: "Email is already registered" });
  }

  try {
    const csrfToken = await startSession(req, user);
    return res.status(201).json({ user, csrfToken });
  } catch (error) {
    console.error("Registration session failed:", error.code ?? error.name);
    return res.status(201).json({ signInRequired: true });
  }
});

router.post("/login", async (req, res) => {
  const email = parseEmail(req.body?.email);
  const password = req.body?.password;
  if (email === null || typeof password !== "string" || !password || Buffer.byteLength(password, "utf8") > MAX_PASSWORD_BYTES) {
    return res.status(400).json({ error: "Enter a valid email address and password" });
  }

  const { rows: [account] } = await pool.query(
    `SELECT user_id, name, email, role, password_hash FROM "User" WHERE email = $1;`,
    [email],
  );
  const hash = account?.password_hash;
  const usableHash = BCRYPT_HASH_PATTERN.test(hash) && bcrypt.getRounds(hash) === BCRYPT_COST;
  const matches = await bcrypt.compare(password, usableHash ? hash : fallbackHash);
  if (!usableHash || !matches) {
    return res.status(401).json({ error: "Invalid email or password" });
  }

  const { password_hash, ...user } = account;
  try {
    const csrfToken = await startSession(req, user);
    return res.json({ user, csrfToken });
  } catch (error) {
    console.error("Login session failed:", error.code ?? error.name);
    return res.status(500).json({ error: "Unable to start session" });
  }
});

router.get("/me", requireLogin, async (req, res) => {
  const csrfToken = await sessionCsrfToken(req);
  if (!csrfToken) return res.status(401).json({ error: "Please log in to continue" });
  return res.json({ user: req.user, csrfToken });
});

router.post("/logout", async (req, res) => {
  if (Number.isInteger(req.session?.userId)) {
    try {
      await promisify(req.session.destroy).call(req.session);
    } catch (error) {
      console.error("Logout session failed:", error.code ?? error.name);
      return res.status(500).json({ error: "Unable to end session" });
    }
  }

  res.clearCookie(SESSION_COOKIE_NAME, { ...SESSION_COOKIE_OPTIONS, secure: req.secure });
  return res.status(204).end();
});

export default router;
