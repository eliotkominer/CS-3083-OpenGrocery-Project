import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { assertIsolatedDatabase, availablePort, startTestServer } from "../../backend/test/isolation.js";

const backend = process.cwd();
const frontend = resolve(backend, "../frontend");
const require = createRequire(backend + "/package.json");
const { Pool } = require("pg");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE ?? "playwright");
const pool = new Pool();
const origin = "http://127.0.0.1:5178";
const demoKeys = ["DEMO_ALEX_PASSWORD", "DEMO_JORDAN_PASSWORD", "DEMO_MORGAN_PASSWORD"];
const env = { ...process.env, SESSION_SECRET: randomBytes(48).toString("hex"), NODE_ENV: "test" };
for (const key of demoKeys) delete env[key];
const sandboxId = randomUUID();
const testEmail = "browser-" + sandboxId + "@example.invalid";
const testPassword = "  " + randomBytes(24).toString("base64url") + "  ";
const safeName = "Jamie Shopper";
const normalList = "Browser list " + sandboxId.slice(0, 8);
const lateList = "Private delayed list " + sandboxId.slice(0, 8);
let passed = 0;
let backendServer, frontendServer, browser, profile;
let activeCase = "startup";
const privateLog = [];
const pendingDeletes = [];
const consoleErrors = [];
const responseStatuses = [];
const sessions = new Set();
const csrfResponses = [];

async function startBackend() {
  await availablePort(3001);
  backendServer = await startTestServer(["src/server.js"], {
    cwd: backend, env: { ...env, PORT: "3001" }, healthUrl: "http://127.0.0.1:3001/api/health/db",
  });
}

function observe(page) {
  page.setDefaultTimeout(7000);
  page.on("pageerror", () => consoleErrors.push("page error"));
  page.on("console", (message) => privateLog.push(message.text()));
  page.on("response", (res) => {
    if (res.url().startsWith(origin + "/api/")) responseStatuses.push(res.status());
    if (res.ok() && res.url().startsWith(origin + "/api/auth/") && res.status() !== 204) {
      csrfResponses.push(res.json().then((body) => body.csrfToken, () => null));
    }
  });
  return page;
}

async function visible(locator) {
  await locator.waitFor({ state: "visible" });
}

async function hidden(locator) {
  await locator.waitFor({ state: "hidden" });
}

async function path(page, target) {
  await page.waitForURL(origin + target);
}

const heading = (page, name) => page.getByRole("heading", { level: 1, name, exact: true });
const nav = (page) => page.getByRole("navigation", { name: "Main" });
const main = (page) => page.getByRole("main");
const navLink = (page, name) => nav(page).getByRole("link", { name, exact: true });
const authField = (page, label) => main(page).getByLabel(label, { exact: true });
const loginButton = (page) => main(page).getByRole("button", { name: "Log in", exact: true });
const registerButton = (page) => main(page).getByRole("button", { name: "Create an account", exact: true });

async function authForm(page, email, password, name) {
  if (name) await authField(page, "Name").fill(name);
  await authField(page, "Email").fill(email);
  await authField(page, "Password").fill(password);
}

async function signIn(page, account) {
  await authForm(page, account.email, account.password);
  await loginButton(page).click();
}

async function logout(page) {
  await nav(page).getByRole("button", { name: "Log out", exact: true }).click();
  await path(page, "/products");
  await visible(navLink(page, "Log in"));
}

async function currentId(context) {
  const cookie = (await context.cookies(origin)).find((item) => item.name === "opengrocery.sid");
  assert.ok(cookie?.httpOnly && cookie.sameSite === "Lax", "Authentication cookie is HttpOnly and SameSite=Lax");
  assert.ok(cookie.expires > Date.now() / 1000 + 29 * 86400, "Cookie persists for reopening");
  const signed = decodeURIComponent(cookie.value);
  const id = signed.slice(2, signed.lastIndexOf("."));
  sessions.add(id);
  return id;
}

async function fits(page) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "No horizontal overflow");
}

async function check(name, fn) {
  activeCase = name;
  await fn();
  passed += 1;
  console.log("PASS", name);
}

try {
  await assertIsolatedDatabase(pool);
  assert.equal(process.env.AUTH_TEST_PROFILE, `${process.env.PGHOST}/browser-profile`, "Use the disposable browser profile");
  const { rows: demo } = await pool.query('SELECT user_id, email, name FROM "User" WHERE user_id IN (301,302,304) ORDER BY user_id');
  const [alex, jordan, morgan] = demo.map((user, i) => ({ ...user, password: process.env[demoKeys[i]] }));
  assert.ok(demo.length === 3 && [alex, jordan, morgan].every((user) => user.password), "Demo fixture is available");
  await availablePort(5178);
  await startBackend();
  frontendServer = await startTestServer(["node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", "5178", "--strictPort"], {
    cwd: frontend, env, healthUrl: origin + "/products",
  });
  browser = await chromium.launch({ headless: true });
  console.log("Browser Chromium", browser.version());
  const desktop = { viewport: { width: 1280, height: 850 }, colorScheme: "light" };
  const shopper = await browser.newContext(desktop);
  const page = observe(await shopper.newPage());

  await check("anonymous catalog, search, latest and missing prices, protected redirects", async () => {
    await page.goto(origin + "/products");
    await visible(page.getByRole("heading", { name: "Bananas", exact: true }));
    await visible(navLink(page, "Log in"));
    await visible(navLink(page, "Register"));
    await page.getByRole("searchbox", { name: "Search products" }).fill("banana");
    await hidden(page.getByRole("heading", { name: "Papaya", exact: true }));
    await page.getByRole("link", { name: "Compare Prices for Bananas" }).click();
    await visible(page.getByText("$0.55", { exact: true }).first());
    await page.goto(origin + "/products/212");
    await visible(page.getByText(/no (?:current|recorded) prices|no price observations/i).first());
    await page.goto(origin + "/admin/reports");
    await path(page, "/login");
    await visible(heading(page, "Log in"));
    await hidden(heading(page, "Administrator reports"));
    await hidden(page.getByText(/your session expired/i));
    await page.goto(origin + "/login");
    await visible(heading(page, "Log in"));
    assert.ok(await authField(page, "Password").evaluate((input) =>
      input.required && input.labels.length === 1 && input.getAttribute("autocomplete") === "current-password"));
    await fits(page);
    for (const attempted of ["/customer", "/lists", "/lists/401", "/lists/401/compare", "/admin"]) {
      await page.goto(origin + attempted);
      await path(page, "/login");
      await visible(heading(page, "Log in"));
    }
  });

  await check("a new product search never shows the previous query's results while it loads", async () => {
    await page.goto(origin + "/products?search=banana");
    await visible(page.getByRole("heading", { name: "Bananas", exact: true }));
    const papaya = (url) => url.pathname === "/api/products" && url.searchParams.get("search") === "papaya";
    const requested = Promise.withResolvers();
    const release = Promise.withResolvers();
    pendingDeletes.push(release);
    await page.route(papaya, async (route) => {
      requested.resolve();
      await release.promise;
      await route.continue().catch(() => {});
    });
    await page.getByRole("searchbox", { name: "Search products" }).fill("papaya");
    await requested.promise;
    await visible(main(page).getByText("Loading products…"));
    await hidden(page.getByRole("heading", { name: "Bananas", exact: true }));
    release.resolve();
    await visible(page.getByRole("heading", { name: "Papaya", exact: true }));
    await hidden(page.getByRole("heading", { name: "Bananas", exact: true }));
    await page.unroute(papaya);
  });

  const signupContext = await browser.newContext({ viewport: { width: 360, height: 780 }, colorScheme: "light" });
  const signup = observe(await signupContext.newPage());

  await check("mobile registration labels, keyboard focus, native validity and policy", async () => {
    await signup.goto(origin + "/register");
    await visible(heading(signup, "Create an account"));
    await fits(signup);
    for (const label of ["Name", "Email", "Password"]) {
      assert.ok(await authField(signup, label).evaluate((input) => input.required && input.labels.length === 1));
    }
    assert.ok(await authField(signup, "Password").evaluate((input) =>
      input.getAttribute("autocomplete") === "new-password" && Boolean(input.getAttribute("aria-describedby"))));
    assert.ok(await registerButton(signup).evaluate((button) => !button.form.checkValidity()));
    await signup.keyboard.press("Tab");
    assert.equal(await signup.evaluate(() => document.activeElement.textContent), "Skip to content");
    assert.ok(await signup.evaluate(() => getComputedStyle(document.activeElement).outlineStyle !== "none"));
    await authField(signup, "Email").focus();
    await signup.keyboard.press("Tab");
    assert.ok(await authField(signup, "Password").evaluate((element) => element === document.activeElement));
    await authForm(signup, testEmail, "short", safeName);
    await registerButton(signup).click();
    await visible(signup.getByRole("alert").getByText("Use at least 15 characters."));
    await authField(signup, "Password").fill("😀".repeat(19));
    await registerButton(signup).click();
    await visible(signup.getByRole("alert").getByText("Use at most 72 UTF-8 bytes."));
  });

  await check("registration backend validation, pending state and automatic customer sign-in", async () => {
    await authField(signup, "Password").fill("passwordpassword");
    await signup.getByRole("button", { name: "Show password" }).click();
    assert.equal(await authField(signup, "Password").getAttribute("type"), "text");
    await signup.getByRole("button", { name: "Hide password" }).click();
    await registerButton(signup).click();
    await visible(signup.getByRole("status").getByText("Choose a less common password"));
    await authField(signup, "Password").fill(testPassword);
    const arrived = Promise.withResolvers();
    const release = Promise.withResolvers();
    let requests = 0;
    const rule = "**/api/auth/register";
    await signup.route(rule, async (route) => {
      requests++;
      arrived.resolve();
      await release.promise;
      await route.continue();
    });
    await registerButton(signup).click();
    await arrived.promise;
    const pending = signup.getByRole("button", { name: "Creating account…" });
    await visible(pending);
    assert.ok(await pending.isDisabled());
    release.resolve();
    await path(signup, "/customer");
    await signup.unroute(rule);
    assert.equal(requests, 1);
    await visible(heading(signup, "Welcome, " + safeName));
    await currentId(signupContext);
    await fits(signup);
    await signup.setViewportSize(desktop.viewport);
    await fits(signup);
    await main(signup).getByRole("link", { name: /manage shopping lists/i }).click();
    await visible(signup.getByText(/you have no shopping lists yet/i));
    await navLink(signup, "Home").click();
    await main(signup).getByRole("link", { name: /browse and compare products/i }).click();
    await visible(signup.getByRole("heading", { name: "Bananas", exact: true }));
  });

  await check("duplicate email and generic login error shown from the backend", async () => {
    await page.goto(origin + "/register");
    await authForm(page, testEmail.toUpperCase(), testPassword, safeName);
    await registerButton(page).click();
    await visible(page.getByRole("status").getByText("Email is already registered"));
    await main(page).getByRole("link", { name: "Log in", exact: true }).click();
    await authForm(page, testEmail, testPassword.trim());
    await loginButton(page).click();
    await visible(page.getByRole("status").getByText("Invalid email or password"));
    await authForm(page, testEmail, testPassword);
    const failedLogin = "**/api/auth/login";
    await page.route(failedLogin, (route) => route.abort("internetdisconnected"));
    await loginButton(page).click();
    await visible(page.getByRole("status").getByText(/could not confirm that you signed in/i));
    await page.unroute(failedLogin);
    await loginButton(page).click();
    await path(page, "/customer");
    await logout(page);
  });

  await check("account creation with a failed session write offers a successful manual login", async () => {
    const recoveryContext = await browser.newContext(desktop);
    const recoveryEmail = "recovery-" + sandboxId + "@example.invalid";
    try {
      const recovery = observe(await recoveryContext.newPage());
      await recovery.goto(origin + "/register");
      await authForm(recovery, recoveryEmail, testPassword, safeName);
      await pool.query(`CREATE FUNCTION browser_reject_sign_in() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          IF NEW.sess->>'userId' IS NOT NULL THEN RAISE EXCEPTION 'browser fixture'; END IF;
          RETURN NEW;
        END; $$`);
      await pool.query('CREATE TRIGGER browser_sign_in_fault BEFORE INSERT ON "session" FOR EACH ROW EXECUTE FUNCTION browser_reject_sign_in()');
      try {
        await registerButton(recovery).click();
        await path(recovery, "/login");
        await visible(recovery.getByRole("status").getByText("Your account was created. Log in to continue."));
        await visible(navLink(recovery, "Register"));
        assert.equal((await recovery.request.get(origin + "/api/auth/me")).status(), 401);
      } finally {
        await pool.query('DROP TRIGGER browser_sign_in_fault ON "session"');
      }
      await signIn(recovery, { email: recoveryEmail, password: testPassword });
      await path(recovery, "/customer");
      await visible(heading(recovery, "Welcome, " + safeName));
    } finally {
      await recoveryContext.close();
    }
  });

  await check("a real 403 preserves authentication", async () => {
    await pool.query("UPDATE \"User\" SET role = 'admin' WHERE email = $1", [testEmail]);
    try {
      await navLink(signup, "Shopping lists").click();
      await path(signup, "/lists");
      await visible(signup.getByRole("alert"));
      await visible(nav(signup).getByText(safeName, { exact: true }));
      await hidden(signup.getByText(/your session expired/i));
      assert.ok(responseStatuses.includes(403));
    } finally {
      await pool.query("UPDATE \"User\" SET role = 'customer' WHERE email = $1", [testEmail]);
    }
  });

  const jordanContext = await browser.newContext(desktop);
  const jordanPage = observe(await jordanContext.newPage());

  await check("Alex and Jordan resume authorized pages in independent contexts", async () => {
    await page.goto(origin + "/lists/401?view=demo#list");
    await path(page, "/login");
    await signIn(page, alex);
    await path(page, "/lists/401?view=demo#list");
    await visible(heading(page, "Weekly Groceries"));
    await visible(navLink(page, "Shopping lists"));
    await hidden(navLink(page, "Reports"));
    await currentId(shopper);
    await jordanPage.goto(origin + "/lists");
    await path(jordanPage, "/login");
    await signIn(jordanPage, jordan);
    await path(jordanPage, "/lists");
    await visible(jordanPage.locator('a[href="/lists/402"]'));
    await hidden(jordanPage.locator('a[href="/lists/401"]'));
    await currentId(jordanContext);
    await page.goto(origin + "/lists/402");
    await visible(page.getByRole("alert").getByText(/shopping list not found/i));
    await jordanPage.goto(origin + "/lists/401");
    await visible(jordanPage.getByRole("alert").getByText(/shopping list not found/i));
    await page.goto(origin + "/admin/reports");
    await visible(heading(page, "Access denied"));
    await visible(nav(page).getByText(alex.name, { exact: true }));
  });

  await check("untrusted browser origins cannot mutate the signed-in session", async () => {
    const other = await shopper.newPage();
    const source = createServer((_req, res) => {
      res.setHeader("Content-Type", "text/html");
      res.end("<!doctype html><title>Test origin</title>");
    });
    try {
      source.listen(0, "127.0.0.1");
      await once(source, "listening");
      const { port } = source.address();
      for (const [host, expected] of [["127.0.0.1", 403], ["localhost", 401]]) {
        await other.goto(`http://${host}:${port}/auth-test`);
        const target = origin + "/api/auth/logout";
        const [received] = await Promise.all([
          other.waitForResponse(target),
          other.evaluate(async (url) => {
            await fetch(url, { method: "POST", credentials: "include", mode: "no-cors" });
          }, target),
        ]);
        assert.equal(received.status(), expected);
        const session = await page.request.get(origin + "/api/auth/me");
        assert.equal(session.status(), 200);
        assert.equal((await session.json()).user.user_id, alex.user_id);
      }
    } finally {
      await other.close();
      source.close();
    }
  });

  await check("customer list creation, rename, items, whole-list totals and deletion", async () => {
    await page.goto(origin + "/lists/401/compare");
    await visible(page.getByText(/ALDI.*\$11\.25/i).first());
    await jordanPage.goto(origin + "/lists/402/compare");
    await visible(jordanPage.getByText(/whole milk/i).first());
    await navLink(page, "Shopping lists").click();
    await page.getByLabel("New list name").fill(normalList);
    await page.getByRole("button", { name: "Create list", exact: true }).click();
    await page.getByRole("link", { name: normalList, exact: true }).click();
    await page.getByRole("button", { name: /rename/i }).click();
    await page.getByLabel("List name", { exact: true }).fill(normalList + " renamed");
    await page.getByRole("button", { name: "Save name" }).click();
    await visible(heading(page, normalList + " renamed"));
    await page.getByLabel("Product", { exact: true }).selectOption("202");
    await page.getByLabel("Quantity", { exact: true }).fill("1.5");
    await page.getByRole("button", { name: "Add to list", exact: true }).click();
    await visible(page.getByRole("listitem").getByRole("link", { name: "Bananas", exact: true }));
    await page.getByLabel("Quantity of Bananas", { exact: true }).fill("2");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await visible(page.getByText(/set Bananas to 2/i));
    await page.getByRole("button", { name: "Remove Bananas", exact: true }).click();
    await hidden(page.getByRole("listitem").getByRole("link", { name: "Bananas", exact: true }));
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: /delete list/i }).click();
    await path(page, "/lists");
    await visible(page.getByText(/deleted "Browser list/i));
  });

  const adminContext = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "light" });
  const admin = observe(await adminContext.newPage());
  await check("Morgan reaches administrator home, reports and appropriate navigation", async () => {
    await admin.goto(origin + "/lists/401");
    await path(admin, "/login");
    await signIn(admin, morgan);
    await path(admin, "/admin");
    await visible(heading(admin, "Welcome, " + morgan.name));
    await admin.getByRole("button", { name: "Sections", exact: true }).click();
    await visible(navLink(admin, "Browse groceries"));
    assert.equal(await navLink(admin, "Browse groceries").getAttribute("href"), "/products");
    await visible(navLink(admin, "Reports"));
    await hidden(navLink(admin, "Shopping lists"));
    await admin.getByRole("button", { name: "Sections", exact: true }).click();
    await fits(admin);
    await main(admin).getByRole("link", { name: /view administrator reports/i }).click();
    await path(admin, "/admin/reports");
    await visible(admin.getByText("Current prices across stores", { exact: true }));
    await admin.getByLabel("From", { exact: true }).fill("2026-12-01");
    await admin.getByRole("button", { name: "Apply", exact: true }).click();
    await visible(admin.getByText(/no .*observations|no data for this range/i).first());
    await admin.goto(origin + "/lists");
    await visible(heading(admin, "Access denied"));
  });

  let persistentPage;
  await check("refresh, browser reopening and backend restart restore session and mutation access", async () => {
    profile = await chromium.launchPersistentContext(process.env.AUTH_TEST_PROFILE, { headless: true, ...desktop });
    persistentPage = observe(profile.pages()[0]);
    await persistentPage.goto(origin + "/login");
    await signIn(persistentPage, alex);
    await path(persistentPage, "/customer");
    const original = await currentId(profile);
    const expiry = (await pool.query('SELECT expire FROM "session" WHERE sid = $1', [original])).rows[0].expire.getTime();
    const sessionArrived = Promise.withResolvers();
    const sessionRelease = Promise.withResolvers();
    pendingDeletes.push(sessionRelease);
    const initialCheck = "**/api/auth/me";
    await persistentPage.route(initialCheck, async (route) => {
      sessionArrived.resolve();
      await sessionRelease.promise;
      await route.continue().catch(() => {});
    });
    await persistentPage.reload();
    await sessionArrived.promise;
    await visible(persistentPage.getByRole("status").getByText("Checking your session…"));
    await hidden(heading(persistentPage, "Welcome, " + alex.name));
    sessionRelease.resolve();
    await visible(heading(persistentPage, "Welcome, " + alex.name));
    await persistentPage.unroute(initialCheck);
    await profile.close();
    profile = await chromium.launchPersistentContext(process.env.AUTH_TEST_PROFILE, { headless: true, ...desktop });
    persistentPage = observe(profile.pages()[0]);
    await persistentPage.goto(origin + "/lists");
    await visible(heading(persistentPage, "My shopping lists"));
    await backendServer.stop();
    await startBackend();
    await persistentPage.reload();
    await visible(persistentPage.locator('a[href="/lists/401"]'));
    const restoredList = "Restored session " + sandboxId.slice(0, 8);
    await persistentPage.getByLabel("New list name").fill(restoredList);
    await persistentPage.getByRole("button", { name: "Create list", exact: true }).click();
    await visible(persistentPage.getByRole("link", { name: restoredList, exact: true }));
    assert.ok(await currentId(profile) === original, "Restored session ID stayed the same");
    assert.equal((await pool.query('SELECT expire FROM "session" WHERE sid = $1', [original])).rows[0].expire.getTime(), expiry);
    assert.ok(await persistentPage.evaluate(() => !document.cookie.includes("opengrocery.sid") &&
      localStorage.length === 0 && sessionStorage.length === 0));
  });

  await check("session check failure hides protected UI and offers recovery", async () => {
    const anonymous = await browser.newContext(desktop);
    try {
      const failed = observe(await anonymous.newPage());
      const rule = "**/api/auth/me";
      await failed.route(rule, (route) => route.abort("internetdisconnected"));
      await failed.goto(origin + "/lists/401");
      await visible(failed.getByRole("alert").getByText(/could not check your session/i));
      await hidden(heading(failed, "Weekly Groceries"));
      await failed.unroute(rule);
      await failed.getByRole("button", { name: "Retry session check" }).click();
      await path(failed, "/login");
      await hidden(failed.getByText(/your session expired/i));
    } finally {
      await anonymous.close();
    }
  });

  await check("network and store logout failures preserve the session; confirmed logout clears it", async () => {
    const rule = "**/api/auth/logout";
    await persistentPage.route(rule, (route) => route.abort("internetdisconnected"));
    await nav(persistentPage).getByRole("button", { name: "Log out", exact: true }).click();
    await visible(persistentPage.getByText(/could not confirm that you logged out/i));
    await visible(persistentPage.locator('a[href="/lists/401"]'));
    await persistentPage.unroute(rule);
    await pool.query("CREATE FUNCTION browser_reject_delete() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'browser fixture'; END; $$");
    await pool.query('CREATE TRIGGER browser_fault BEFORE DELETE ON "session" FOR EACH ROW EXECUTE FUNCTION browser_reject_delete()');
    try {
      await nav(persistentPage).getByRole("button", { name: "Log out", exact: true }).click();
      await visible(persistentPage.getByText("Unable to end session", { exact: true }));
      await visible(persistentPage.locator('a[href="/lists/401"]'));
    } finally {
      await pool.query('DROP TRIGGER browser_fault ON "session"');
    }
    await logout(persistentPage);
    assert.ok(!(await profile.cookies(origin)).some((cookie) => cookie.name === "opengrocery.sid"));
    await persistentPage.goto(origin + "/lists/401");
    await path(persistentPage, "/login");
    await jordanPage.goto(origin + "/lists");
    await visible(jordanPage.locator('a[href="/lists/402"]'));
  });

  await check("late mutation from the previous account cannot navigate or show private history", async () => {
    await page.goto(origin + "/lists");
    await page.getByLabel("New list name").fill(lateList);
    await page.getByRole("button", { name: "Create list", exact: true }).click();
    await page.getByRole("link", { name: lateList, exact: true }).click();
    const deletion = "**/api" + new URL(page.url()).pathname;
    const received = Promise.withResolvers();
    const release = Promise.withResolvers();
    const delivered = Promise.withResolvers();
    pendingDeletes.push(release);
    await page.route(deletion, async (route) => {
      if (route.request().method() !== "DELETE") return route.continue();
      const real = await route.fetch();
      received.resolve(real.status());
      await release.promise;
      await route.fulfill({ response: real }).catch(() => {});
      delivered.resolve();
    });
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: /delete list/i }).click();
    assert.equal(await received.promise, 204);
    await logout(page);
    await navLink(page, "Log in").click();
    await signIn(page, jordan);
    await path(page, "/customer");
    release.resolve();
    await delivered.promise;
    await page.unroute(deletion);
    await visible(heading(page, "Welcome, " + jordan.name));
    await navLink(page, "Shopping lists").click();
    await visible(page.locator('a[href="/lists/402"]'));
    await hidden(page.getByText(lateList));
    await hidden(page.locator('a[href="/lists/401"]'));
  });

  await check("customer Home shows a failed list action only in the session that made it", async () => {
    const items = "**/api/lists/402/items";
    const addFirstProduct = async () => {
      const product = main(page).getByRole("combobox", { name: "Product" });
      await product.locator("option").nth(1).waitFor({ state: "attached" });
      await product.selectOption({ index: 1 });
      await main(page).getByRole("button", { name: "Add to list", exact: true }).click();
    };
    const home = () => page.getByRole("link", { name: "Home", exact: true }).first().click();

    await navLink(page, "Shopping lists").click();
    await page.locator('a[href="/lists/402"]').click();
    await page.route(items, (route) => route.request().method() === "POST"
      ? route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "Simulated item failure" }) })
      : route.continue());
    await addFirstProduct();
    await visible(main(page).getByText("Simulated item failure").first());
    await home();
    await visible(heading(page, "Welcome, " + jordan.name));
    await visible(main(page).getByText("Your last action failed: Simulated item failure"));
    await page.unroute(items);

    const requested = Promise.withResolvers();
    const release = Promise.withResolvers();
    const delivered = Promise.withResolvers();
    pendingDeletes.push(release);
    await page.route(items, async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      requested.resolve();
      await release.promise;
      await route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "Late item failure" }) }).catch(() => {});
      delivered.resolve();
    });
    await navLink(page, "Shopping lists").click();
    await page.locator('a[href="/lists/402"]').click();
    await addFirstProduct();
    await requested.promise;
    await logout(page);
    await navLink(page, "Log in").click();
    await signIn(page, jordan);
    await path(page, "/customer");
    release.resolve();
    await delivered.promise;
    await page.unroute(items);
    await visible(heading(page, "Welcome, " + jordan.name));
    await hidden(page.getByText(/last action failed/i));
    await hidden(page.getByText("Late item failure"));
  });

  await check("tabs sharing a cookie revalidate on sign-out and account change", async () => {
    const shared = await browser.newContext(desktop);
    try {
      const first = observe(await shared.newPage());
      const second = observe(await shared.newPage());
      await first.goto(origin + "/login");
      await signIn(first, alex);
      await path(first, "/customer");
      await navLink(first, "Shopping lists").click();
      await visible(first.locator('a[href="/lists/401"]'));
      const oldToken = (await (await first.request.get(origin + "/api/auth/csrf")).json()).csrfToken;
      assert.ok(typeof oldToken === "string");
      csrfResponses.push(Promise.resolve(oldToken));
      await second.goto(origin + "/customer");
      await visible(heading(second, "Welcome, " + alex.name));
      await logout(second);
      await path(first, "/login");
      await hidden(first.locator('a[href="/lists/401"]'));
      await hidden(first.getByText(/your session expired/i));
      await navLink(second, "Log in").click();
      await signIn(second, jordan);
      await path(second, "/customer");
      await path(first, "/lists");
      await visible(first.locator('a[href="/lists/402"]'));
      await hidden(first.locator('a[href="/lists/401"]'));

      await check("a stale mutation is rejected and never replayed under the new account", async () => {
        let writes = 0;
        const rule = "**/api/lists";
        const rejectedName = "Rejected list " + sandboxId.slice(0, 8);
        await first.route(rule, (route) => {
          if (route.request().method() !== "POST") return route.continue();
          writes++;
          return route.continue({ headers: { ...route.request().headers(), "x-csrf-token": oldToken } });
        });
        try {
          const rechecked = first.waitForResponse(origin + "/api/auth/me");
          await first.getByLabel("New list name").fill(rejectedName);
          await first.getByRole("button", { name: "Create list", exact: true }).click();
          await visible(first.getByText("Your session could not be verified. Please try again.", { exact: true }));
          assert.equal((await rechecked).status(), 200);
          assert.equal(writes, 1);
          assert.equal((await pool.query("SELECT 1 FROM shoppinglist WHERE name = $1", [rejectedName])).rowCount, 0);
        } finally {
          await first.unroute(rule);
        }
      });
    } finally {
      await shared.close();
    }
  });

  await check("expired active session redirects to login with a specific notice", async () => {
    await navLink(page, "Home").click();
    const id = await currentId(shopper);
    await pool.query('UPDATE "session" SET expire = NOW() - INTERVAL \'1 day\' WHERE sid = $1', [id]);
    await navLink(page, "Shopping lists").click();
    await path(page, "/login");
    await visible(page.getByRole("status").getByText("Your session expired. Log in to continue."));
    await hidden(page.locator('a[href="/lists/402"]'));
    assert.ok(await page.evaluate(() => !document.cookie.includes("opengrocery.sid") &&
      localStorage.length === 0 && sessionStorage.length === 0));
    assert.equal(consoleErrors.length, 0, "No page JavaScript errors");
    const tokens = (await Promise.all(csrfResponses)).filter(Boolean);
    assert.ok(tokens.length > 0, "Token responses were inspected");
    for (const value of [testPassword, ...sessions, ...tokens, ...demoKeys.map((key) => process.env[key])]) {
      assert.ok(privateLog.every((line) => !line.includes(value)), "Browser logs omit private authentication material");
    }
  });
  console.log("Browser scenario count:", passed);
  console.log("Observed response statuses:", [...new Set(responseStatuses)].sort((a,b) => a-b).join(", "));
} catch (error) {
  console.error("FAIL", activeCase, "-", error.message.split("\n")[0]);
  process.exitCode = 1;
} finally {
  for (const pending of pendingDeletes) pending.resolve();
  await Promise.allSettled([profile?.close(), browser?.close()]);
  await Promise.allSettled([backendServer?.stop(), frontendServer?.stop()]);
  await pool.end();
}
