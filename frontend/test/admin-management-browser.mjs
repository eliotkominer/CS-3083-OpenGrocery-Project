import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { setTimeout } from "node:timers/promises";

const backend = process.cwd();
const frontend = resolve(backend, "../frontend");
const require = createRequire(resolve(backend, "package.json"));
const { Pool } = require("pg");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE ?? "playwright");
const origin = "http://127.0.0.1:5178";
const priceUrl = `${origin}/api/admin/prices`;
const productUrl = `${origin}/api/admin/products`;
const screenshotDir = process.env.ADMIN_SCREENSHOT_DIR;
const accountKeys = ["DEMO_ALEX_PASSWORD", "DEMO_JORDAN_PASSWORD", "DEMO_MORGAN_PASSWORD"];
const env = { ...process.env, SESSION_SECRET: randomBytes(48).toString("hex"), NODE_ENV: "test" };
for (const key of accountKeys) delete env[key];

const pool = new Pool();
const servers = [];
const pageErrors = [];
let browser;
let activeCase = "startup";
let passed = 0;

async function startServer(cwd, args, healthUrl) {
  const child = spawn(process.execPath, args, { cwd, env: { ...env, PORT: "3001" }, stdio: "ignore" });
  servers.push({ child, done: once(child, "close") });
  for (let i = 0; i < 100 && child.exitCode === null; i++) {
    if (await fetch(healthUrl).then((response) => response.ok).catch(() => false)) return;
    await setTimeout(50);
  }
  assert.fail("Test server did not become ready");
}

async function openPage(width = 1280) {
  const context = await browser.newContext({ viewport: { width, height: 850 }, colorScheme: "light" });
  const page = await context.newPage();
  page.setDefaultTimeout(7000);
  page.on("pageerror", () => pageErrors.push(activeCase));
  return page;
}

const main = (page) => page.getByRole("main");
const heading = (page, name) => main(page).getByRole("heading", { name, exact: true });
const field = (page, label) => main(page).getByLabel(label);
const select = (page, label) => main(page).getByRole("combobox", { name: new RegExp(`^${label}\\b`, "i") });
const button = (page, name) => main(page).getByRole("button", { name, exact: true });
const navLink = (page, name) => page.getByRole("navigation", { name: "Main" }).getByRole("link", { name, exact: true });
const visible = (locator) => locator.waitFor({ state: "visible" });
const hidden = (locator) => locator.waitFor({ state: "hidden" });
const path = (page, target) => page.waitForURL(origin + target);
const notice = (page, text) => main(page).getByRole("status").getByText(text);
const storeError = /store.*(?:not found|no longer exists)/i;

async function signIn(page, account, { inApp = false } = {}) {
  if (inApp) await navLink(page, "Log in").click();
  else await page.goto(origin + "/login");
  await field(page, "Email").fill(account.email);
  await field(page, "Password").fill(account.password);
  await button(page, "Log in").click();
  await visible(heading(page, `Welcome, ${account.name}`));
}

async function choose(page, label, optionText) {
  const input = select(page, label);
  const option = input.locator("option").filter({ hasText: optionText });
  await input.selectOption(await option.getAttribute("value"));
}

async function fillPrice(page, price, observedAt, store = /Target.*Albany Test Branch/i) {
  await choose(page, "Product", /Bananas.*1(?:\.00)?\s*lb/i);
  await choose(page, "Store", store);
  await field(page, "Price ($)").fill(price);
  if (observedAt) await field(page, "Observation date and time").fill(observedAt);
}

async function fillProduct(page, name) {
  for (const [label, value] of Object.entries({ Name: name, "Package size": "12.00", Unit: "oz", Category: "Pantry" })) {
    await field(page, label).fill(value);
  }
}

function priceRow(page, amount, submitter) {
  return main(page).getByRole("row").filter({ hasText: "Bananas" }).filter({ hasText: "Target" })
    .filter({ hasText: amount }).filter({ hasText: submitter });
}

async function capture(page, file, anchor) {
  if (!screenshotDir) return;
  if (anchor) await anchor.scrollIntoViewIfNeeded();
  await page.screenshot({ path: resolve(screenshotDir, file), animations: "disabled" });
}

async function fits(page) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "Page has no horizontal overflow");
}

async function check(name, run) {
  activeCase = name;
  await run();
  passed++;
  console.log("PASS", name);
}

async function duringWrite(page, url, method, submit, during, { holdResponse = false } = {}) {
  const release = Promise.withResolvers();
  const upstream = Promise.withResolvers();
  await page.route(url, async (route) => {
    const response = holdResponse ? await route.fetch() : null;
    upstream.resolve(response?.status());
    await release.promise;
    if (response) await route.fulfill({ response });
    else await route.continue();
  }, { times: 1 });
  const matches = (request) => request.url() === url && request.method() === method;
  try {
    await Promise.all([page.waitForRequest(matches), submit.click()]);
    let reply;
    try {
      await during(await upstream.promise);
    } finally {
      const received = page.waitForResponse((response) => matches(response.request()));
      release.resolve();
      reply = await received;
    }
    return reply;
  } finally {
    release.resolve();
  }
}

try {
  assert.ok(process.env.PGHOST?.startsWith("/tmp/opengrocery-auth."), "Run through the isolated authentication harness");
  const { rows: [connection] } = await pool.query("SELECT current_user = 'opengrocery_auth_test' AS isolated");
  assert.ok(connection.isolated, "Use the disposable test database");
  const { rows: demo } = await pool.query('SELECT email, name FROM "User" WHERE user_id IN (301, 302, 304) ORDER BY user_id');
  const [alex, jordan, morgan] = demo.map((account, i) => ({ ...account, password: process.env[accountKeys[i]] }));
  assert.ok(demo.length === 3 && [alex, jordan, morgan].every((account) => account.password), "Disposable accounts are provisioned");
  if (screenshotDir) await mkdir(screenshotDir, { recursive: true });

  for (const port of [3001, 5178]) {
    const occupied = await fetch(`http://127.0.0.1:${port}`, { signal: AbortSignal.timeout(1500) }).then(() => true, () => false);
    assert.ok(!occupied, "Test server port is already in use");
  }
  await startServer(backend, ["src/server.js"], "http://127.0.0.1:3001/api/health/db");
  await startServer(frontend, ["node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", "5178", "--strictPort"], origin + "/products");
  browser = await chromium.launch({ headless: true });
  const guest = await openPage();
  const admin = await openPage();

  await check("anonymous visitors must log in before either management page", async () => {
    for (const route of ["/admin/prices", "/admin/products"]) {
      await guest.goto(origin + route);
      await path(guest, "/login");
      await visible(heading(guest, "Log in"));
      await hidden(navLink(guest, "Prices"));
      await hidden(navLink(guest, "Manage products"));
    }
  });

  await check("Alex and Jordan are denied both administrator pages", async () => {
    for (const account of [alex, jordan]) {
      const page = await openPage();
      await signIn(page, account);
      for (const route of ["/admin/prices", "/admin/products"]) {
        await page.goto(origin + route);
        await visible(heading(page, "Access denied"));
        await hidden(navLink(page, "Prices"));
        await hidden(navLink(page, "Manage products"));
      }
      await page.context().close();
    }
  });

  await check("Morgan opens price management, product management and reports from home", async () => {
    await signIn(admin, morgan);
    for (const [route, title] of [["/admin/reports", "Reports and statistics"], ["/admin/products", "Product management"], ["/admin/prices", "Price management"]]) {
      await main(admin).locator(`a[href="${route}"]`).click();
      await path(admin, route);
      await visible(heading(admin, title));
      if (route === "/admin/reports") await visible(admin.getByText("Current prices across stores", { exact: true }));
      if (route !== "/admin/prices") await navLink(admin, "Home").click();
    }
    await visible(heading(admin, "Unattributed observations"));
    await visible(heading(admin, "Products without prices"));
    await fits(admin);
  });

  await check("price entry shows pending and success, preserves history and updates the public comparison", async () => {
    await fillPrice(admin, "0.42", "2026-12-06T10:40");
    const gate = Promise.withResolvers();
    await admin.route(priceUrl, async (route) => {
      await gate.promise;
      await route.continue();
    }, { times: 1 });
    try {
      await Promise.all([
        admin.waitForRequest((request) => request.url() === priceUrl && request.method() === "POST"),
        button(admin, "Record price").click(),
      ]);
      const pending = button(admin, "Recording…");
      await visible(pending);
      assert.ok(await pending.isDisabled());
    } finally {
      gate.resolve();
    }
    await visible(notice(admin, "Price recorded."));
    const inserted = priceRow(admin, "$0.42", morgan.name);
    await visible(inserted);
    await visible(inserted.getByText("2026-12-06 10:40:00", { exact: true }));
    await visible(main(admin).getByRole("row").filter({ hasText: alex.name }).first());
    await capture(admin, "admin-price-entry.png", heading(admin, "Record a price"));
    if (screenshotDir) {
      await heading(admin, "Attributed observations").evaluate((element) => element.scrollIntoView({ block: "start", behavior: "instant" }));
      await capture(admin, "admin-price-inspection.png");
    }

    await guest.goto(origin + "/products");
    await guest.getByRole("link", { name: "Compare Prices for Bananas" }).click();
    const branch = guest.getByRole("row").filter({ hasText: "Target" });
    await visible(branch.getByText(/\$0\.42/));
  });

  await check("an older price appears in inspection while the newer public price stays current", async () => {
    await fillPrice(admin, "0.97", "2026-11-01T07:15");
    await button(admin, "Record price").click();
    await visible(priceRow(admin, "$0.97", morgan.name));
    await guest.reload();
    await visible(guest.getByRole("row").filter({ hasText: "Target" }).getByText(/\$0\.42/));
    await hidden(guest.getByText(/\$0\.97/));
  });

  await check("a stale store selection receives a real API error on the form and on administrator home", async () => {
    const { rows: [store] } = await pool.query(`
      INSERT INTO Store (retailer_id, branch_name, street, city, state, zip_code)
      SELECT retailer_id, 'Browser test branch', '8 Test Street', 'Albany', 'NY', '12207'
      FROM Retailer WHERE name = 'Target'
      RETURNING store_id`);
    try {
      await admin.reload();
      await fillPrice(admin, "0.55", null, /Browser test branch/i);
      await pool.query("DELETE FROM Store WHERE store_id = $1", [store.store_id]);
      const [response] = await Promise.all([
        admin.waitForResponse((response) => response.url() === priceUrl && response.request().method() === "POST"),
        button(admin, "Record price").click(),
      ]);
      assert.equal(response.status(), 404);
      await visible(main(admin).getByText(storeError));
      await navLink(admin, "Products").click();
      await path(admin, "/products");
      await hidden(main(admin).getByText(storeError));
      await navLink(admin, "Home").click();
      await path(admin, "/admin");
      await visible(main(admin).getByText(storeError));
    } finally {
      await pool.query("DELETE FROM Store WHERE store_id = $1", [store.store_id]);
    }
  });

  const name = "Cranberry Oat Cluster";
  const corrected = "Cranberry Oat Clusters";
  let originalListSize;
  let comparisonLink;
  const edits = () => main(admin).getByRole("button", { name: /^Edit / });
  const edit = (product) => button(admin, `Edit ${product}`);

  await check("product creation shows validation, refreshes the full list and makes the package publicly browsable", async () => {
    await navLink(admin, "Manage products").click();
    await visible(heading(admin, "Add product"));
    await visible(edit("Bananas"));
    originalListSize = await edits().count();
    await field(admin, "Name").fill("  ");
    await field(admin, "Package size").fill("24.50");
    await field(admin, "Unit").fill("oz");
    await field(admin, "Category").fill("Pantry");
    const [rejected] = await Promise.all([
      admin.waitForResponse((response) => response.url() === `${origin}/api/admin/products` && response.request().method() === "POST"),
      button(admin, "Add product").click(),
    ]);
    assert.equal(rejected.status(), 400);
    await visible(notice(admin, /name is required/i));
    await field(admin, "Name").fill(name);
    await button(admin, "Add product").click();
    await visible(notice(admin, /(?:added|created)/i));
    await visible(edit(name));
    assert.equal(await edits().count(), originalListSize + 1);

    await guest.goto(origin + "/products");
    const link = guest.getByRole("link", { name: `Compare Prices for ${name}`, exact: true });
    comparisonLink = await link.getAttribute("href");
    await link.click();
    await visible(heading(guest, name));
    await visible(guest.getByText("No recorded prices.", { exact: true }));
  });

  await check("product edit loads existing values, shows the updated full list and preserves its public URL", async () => {
    await edit(name).click();
    await visible(heading(admin, "Edit product"));
    assert.equal(await field(admin, "Name").inputValue(), name);
    assert.equal(await field(admin, "Unit").inputValue(), "oz");
    assert.equal(Number(await field(admin, "Package size").inputValue()), 24.5);
    assert.equal(await field(admin, "Brand").inputValue(), "");
    await field(admin, "Name").fill(corrected);
    await field(admin, "Brand").fill("Test Pantry");
    await button(admin, "Save changes").click();
    await visible(notice(admin, /(?:saved|updated)/i));
    await visible(edit(corrected));
    await hidden(edit(name));
    assert.equal(await edits().count(), originalListSize + 1);
    await capture(admin, "admin-product-management.png", heading(admin, "Product management"));

    await guest.goto(origin + "/products");
    const link = guest.getByRole("link", { name: `Compare Prices for ${corrected}`, exact: true });
    assert.equal(await link.getAttribute("href"), comparisonLink);
    await link.click();
    await visible(heading(guest, corrected));
    await visible(guest.getByText("Test Pantry", { exact: true }));
  });

  await check("management pages fit narrow screens, controls are labeled and the price table scrolls by keyboard", async () => {
    await admin.setViewportSize({ width: 390, height: 844 });
    await navLink(admin, "Prices").click();
    await visible(priceRow(admin, "$0.42", morgan.name));
    await fits(admin);
    for (const control of [select(admin, "Product"), select(admin, "Store"), field(admin, "Price ($)")]) {
      assert.ok(await control.evaluate((input) => input.required && input.labels.length > 0));
    }
    await select(admin, "Product").focus();
    await admin.keyboard.press("Tab");
    assert.ok(await select(admin, "Store").evaluate((input) => input === document.activeElement));
    await admin.setViewportSize({ width: 320, height: 800 });
    await fits(admin);
    await admin.setViewportSize({ width: 390, height: 844 });
    await capture(admin, "admin-price-mobile.png", heading(admin, "Price management"));

    const priceTable = main(admin).getByRole("region", { name: "Attributed observations", exact: true });
    await priceTable.focus();
    assert.ok(await priceTable.evaluate((element) => element === document.activeElement && element.scrollWidth > element.clientWidth),
      "The overflow region itself receives keyboard focus");
    await admin.keyboard.press("ArrowRight");
    await admin.waitForFunction(() => document.activeElement?.scrollLeft > 0);

    await navLink(admin, "Manage products").click();
    await visible(edit(corrected));
    await fits(admin);
    await admin.setViewportSize({ width: 320, height: 800 });
    await fits(admin);
  });

  await check("pending price submission survives navigation and refreshes inspection with one new row", async () => {
    await admin.setViewportSize({ width: 1280, height: 850 });
    await navLink(admin, "Prices").click();
    await visible(heading(admin, "Attributed observations"));
    await fillPrice(admin, "0.63", "2026-12-06T10:45");
    const added = priceRow(admin, "$0.63", morgan.name);
    const reply = await duringWrite(admin, priceUrl, "POST", button(admin, "Record price"), async () => {
      await navLink(admin, "Home").click();
      await path(admin, "/admin");
      await navLink(admin, "Prices").click();
      await visible(heading(admin, "Attributed observations"));
      await visible(field(admin, "Price ($)"));
      const submit = main(admin).getByRole("button", { name: /^(Recording…|Record price)$/ });
      assert.ok(await submit.isDisabled(), "The reopened price form must block a repeat submission");
      await hidden(added);
    });
    assert.equal(reply.status(), 201);
    await visible(notice(admin, "Price recorded."));
    await visible(added);
    assert.equal(await added.count(), 1);
    await navLink(admin, "Home").click();
    await visible(notice(admin, "Price recorded."));
    await navLink(admin, "Prices").click();
    await visible(notice(admin, "Price recorded."));
  });

  const pendingProduct = "Navigation Test Oat Bar";
  const editedProduct = "Navigation Test Oat Bars";
  const productSubmit = main(admin).locator('form button[type="submit"]');

  await check("pending product creation survives public navigation and refreshes the catalog", async () => {
    await navLink(admin, "Manage products").click();
    await visible(edit("Bananas"));
    await fillProduct(admin, pendingProduct);
    const reply = await duringWrite(admin, productUrl, "POST", button(admin, "Add product"), async () => {
      await navLink(admin, "Products").click();
      await path(admin, "/products");
      await navLink(admin, "Manage products").click();
      await visible(edit("Bananas"));
      assert.ok(await productSubmit.isDisabled(), "The reopened product form must block a repeat submission");
      await hidden(edit(pendingProduct));
    });
    assert.equal(reply.status(), 201);
    await visible(notice(admin, `Added ${pendingProduct}.`));
    await visible(edit(pendingProduct));
    assert.equal(await edit(pendingProduct).count(), 1);
  });

  await check("pending product edit survives navigation and refreshes the edited row", async () => {
    const productLink = main(admin).getByRole("link", { name: pendingProduct, exact: true });
    const href = await productLink.getAttribute("href");
    const productId = href.split("/").at(-1);
    await edit(pendingProduct).click();
    await field(admin, "Name").fill(editedProduct);
    const reply = await duringWrite(admin, `${productUrl}/${productId}`, "PATCH", button(admin, "Save changes"), async () => {
      await navLink(admin, "Home").click();
      await path(admin, "/admin");
      await navLink(admin, "Manage products").click();
      await visible(edit(pendingProduct));
      assert.ok(await productSubmit.isDisabled(), "The reopened product form must block saves until the edit finishes");
      assert.ok(await edit(pendingProduct).isDisabled(), "The catalog must block opening another editor during a pending edit");
    });
    assert.equal(reply.status(), 200);
    await visible(notice(admin, `Updated ${editedProduct}.`));
    await visible(edit(editedProduct));
    await hidden(edit(pendingProduct));
    assert.equal(await main(admin).getByRole("link", { name: editedProduct, exact: true }).getAttribute("href"), href);
  });

  await check("a price error received away from the form remains visible on Home and return", async () => {
    await navLink(admin, "Prices").click();
    await visible(heading(admin, "Attributed observations"));
    await fillPrice(admin, "0.123", null);
    const reply = await duringWrite(admin, priceUrl, "POST", button(admin, "Record price"), async () => {
      await navLink(admin, "Home").click();
      await path(admin, "/admin");
    });
    assert.equal(reply.status(), 400);
    const error = /price must be between .* with at most two decimal places/i;
    await visible(notice(admin, error));
    await navLink(admin, "Prices").click();
    await visible(notice(admin, error));
    await visible(button(admin, "Record price"));
    assert.ok(await button(admin, "Record price").isEnabled());
  });

  await check("a late result stays with the signed-out administrator after switching accounts", async () => {
    const saved = "Previous Account Oat Bar";
    const oldNotice = `Added ${saved}.`;
    const logout = admin.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "Log out", exact: true });
    await pool.query('UPDATE "User" SET role = $1 WHERE email = $2', ["admin", alex.email]);
    try {
      await navLink(admin, "Manage products").click();
      await visible(edit("Bananas"));
      await fillProduct(admin, saved);
      const reply = await duringWrite(admin, productUrl, "POST", button(admin, "Add product"), async (status) => {
        assert.equal(status, 201, "The previous administrator's write committed before switching");
        await logout.click();
        await path(admin, "/products");
        await hidden(notice(admin, oldNotice));
        await signIn(admin, alex, { inApp: true });
        await navLink(admin, "Manage products").click();
        await visible(edit(saved));
        assert.ok(await button(admin, "Add product").isEnabled(), "The previous account's pending status cannot lock the new account");
      }, { holdResponse: true });
      assert.equal(reply.status(), 201);
      await reply.finished();
      await navLink(admin, "Home").click();
      await visible(heading(admin, `Welcome, ${alex.name}`));
      await hidden(notice(admin, oldNotice));
      await navLink(admin, "Manage products").click();
      await visible(edit(saved));
      await hidden(notice(admin, oldNotice));
    } finally {
      await pool.query('UPDATE "User" SET role = $1 WHERE email = $2', ["customer", alex.email]);
    }
  });

  assert.deepEqual(pageErrors, [], "No page JavaScript errors");
  console.log("Administrator browser scenario count:", passed);
} catch (error) {
  console.error("FAIL", activeCase, "-", error.message.split("\n")[0]);
  process.exitCode = 1;
} finally {
  const shutdown = servers.map(({ child, done }) => {
    child.kill();
    return done;
  });
  await Promise.allSettled([browser?.close(), ...shutdown]);
  await pool.end();
}
