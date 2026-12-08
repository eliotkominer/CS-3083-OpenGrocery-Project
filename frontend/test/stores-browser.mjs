// Chromium checks for store lookup (UC04) and store management (UC14).
// Run from backend/ through test/run-isolated-auth.sh --browser, which
// supplies a disposable database with migration 08 and the demo passwords.

import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { assertIsolatedDatabase, availablePort, startTestServer } from "../../backend/test/isolation.js";

const backendDir = process.cwd();
const frontendDir = resolve(backendDir, "../frontend");
const require = createRequire(backendDir + "/package.json");
const { Pool } = require("pg");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE ?? "playwright");

const BACKEND_PORT = 3001;
const FRONTEND_PORT = 5179;
const origin = `http://127.0.0.1:${FRONTEND_PORT}`;
const accounts = {
  alex: { email: "alex@example.invalid", password: process.env.DEMO_ALEX_PASSWORD },
  morgan: { email: "admin@example.invalid", password: process.env.DEMO_MORGAN_PASSWORD },
};
const env = { ...process.env, SESSION_SECRET: randomBytes(48).toString("hex"), NODE_ENV: "test" };
for (const key of ["DEMO_ALEX_PASSWORD", "DEMO_JORDAN_PASSWORD", "DEMO_MORGAN_PASSWORD"]) delete env[key];

const pool = new Pool();
const servers = [];
const pageErrors = [];
let browser;
let passed = 0;
let activeCase = "startup";

async function check(name, run) {
  activeCase = name;
  await run();
  passed += 1;
  console.log("PASS", name);
}

async function newPage() {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  page.setDefaultTimeout(7000);
  page.on("pageerror", (error) => pageErrors.push(error.message));
  return page;
}

const main = (page) => page.getByRole("main");
const heading = (page, name) => main(page).getByRole("heading", { level: 1, name, exact: true });
const visible = (locator) => locator.waitFor({ state: "visible" });
const nav = (page, name) => page.getByRole("navigation", { name: "Main" }).getByRole("link", { name, exact: true });
const button = (page, name) => main(page).getByRole("button", { name, exact: true });

async function signIn(account, page) {
  if (page) {
    await nav(page, "Log in").click();
  } else {
    page = await newPage();
    await page.goto(origin + "/login");
  }
  await main(page).getByLabel("Email", { exact: true }).fill(account.email);
  await main(page).getByLabel("Password", { exact: true }).fill(account.password);
  await main(page).getByRole("button", { name: "Log in", exact: true }).click();
  await visible(main(page).getByRole("heading", { name: /^Welcome/ }));
  return page;
}

async function fillStore(form, fields) {
  if (fields.retailer) await form.getByLabel("Retailer").selectOption({ label: fields.retailer });
  const labels = {
    branch: "Branch name (optional)", street: "Street", city: "City", state: "State",
    zip: "ZIP code", latitude: "Latitude (optional)", longitude: "Longitude (optional)",
  };
  for (const [name, label] of Object.entries(labels)) {
    if (fields[name] !== undefined) await form.getByLabel(label, { exact: true }).fill(fields[name]);
  }
}

try {
  assert.ok(accounts.alex.password && accounts.morgan.password, "Load the private demo password file");
  await assertIsolatedDatabase(pool);
  await availablePort(BACKEND_PORT);
  await availablePort(FRONTEND_PORT);

  // The Vite proxy sends /api to port 3001, so the backend must use it.
  servers.push(await startTestServer(["src/server.js"], {
    cwd: backendDir, env: { ...env, PORT: String(BACKEND_PORT) },
    healthUrl: `http://127.0.0.1:${BACKEND_PORT}/api/health/db`,
  }));
  servers.push(await startTestServer(
    ["node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", String(FRONTEND_PORT), "--strictPort"],
    { cwd: frontendDir, env, healthUrl: origin },
  ));
  browser = await chromium.launch({ headless: true });
  const visitor = await newPage();

  await check("anonymous lookup filters by city and state (Q18) and keeps filters in the URL", async () => {
    await visitor.goto(origin + "/products");
    await visitor.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Stores", exact: true }).click();
    await visible(heading(visitor, "Stores"));
    await visible(main(visitor).getByText("4 stores", { exact: true }));
    await main(visitor).getByLabel("City").selectOption({ label: "Albany" });
    await main(visitor).getByLabel("State").selectOption({ label: "NY" });
    await visible(main(visitor).getByText("3 stores match"));
    assert.match(visitor.url(), /city=albany/);
  });

  await check("retailer filter and empty results", async () => {
    await main(visitor).getByRole("button", { name: "Clear filters" }).click();
    await main(visitor).getByLabel("Retailer").selectOption({ label: "Walmart (2 stores)" });
    await visible(main(visitor).getByText("2 stores match"));
    await main(visitor).getByLabel("Search").fill("nowhere-xyz");
    await visible(main(visitor).getByText("No stores match these filters."));
  });

  await check("an invalid filter shows the server's message", async () => {
    await visitor.goto(origin + "/stores?state=New%20York");
    await visible(main(visitor).getByRole("alert").getByText("State must be a two-letter code, such as NY"));
  });

  await check("a failed retailer load disables only the retailer filter", async () => {
    const page = await newPage();
    await page.route("**/api/retailers", (route) => route.fulfill({ status: 500, json: { error: "Down" } }));
    await page.goto(origin + "/stores");
    await visible(main(page).getByText("Could not load retailers, so this filter is unavailable."));
    assert.ok(await main(page).getByLabel("Retailer").isDisabled());
    await visible(main(page).getByText("4 stores", { exact: true }));
    await page.context().close();
  });

  await check("store page shows the address and latest prices; bad IDs explain themselves", async () => {
    await visitor.goto(origin + "/stores");
    await main(visitor).getByRole("link", { name: "Walmart — Brooklyn Test Branch" }).click();
    await visible(heading(visitor, "Walmart — Brooklyn Test Branch"));
    await visible(main(visitor).getByText("10 Demo Street, Brooklyn, NY 11201"));
    assert.equal(await main(visitor).locator("tbody tr").count(), 8);
    await visitor.goto(origin + "/stores/999");
    await visible(main(visitor).getByText("This store does not exist."));
    await visitor.goto(origin + "/stores/abc");
    await visible(main(visitor).getByText("Invalid store ID"));
  });

  await check("store management is closed to visitors and customers", async () => {
    await visitor.goto(origin + "/admin/stores");
    await visitor.waitForURL(origin + "/login");
    const alex = await signIn(accounts.alex);
    await visible(main(alex).getByRole("link", { name: /Look up stores/ }));
    assert.equal(await alex.getByRole("link", { name: "Manage stores" }).count(), 0);
    await alex.goto(origin + "/admin/stores");
    await visible(heading(alex, "Access denied"));
    await alex.context().close();
  });

  const admin = await signIn(accounts.morgan);
  const addForm = main(admin).locator(".admin-panel form.store-form");
  async function openStoreForm() {
    if (!(await addForm.isVisible())) await button(admin, "New store").click();
  }
  const editor = (storeId) => main(admin).locator(".store-edit-row").filter({
    has: admin.getByRole("heading", { name: `Edit store ${storeId}` }),
  });

  await check("adding a store reloads the full list and keeps open edit drafts", async () => {
    await admin.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Manage stores" }).click();
    await visible(main(admin).getByText("All stores (4)"));
    await main(admin).getByRole("button", { name: /^Edit store 101,/ }).click();
    await editor(101).getByLabel("Branch name (optional)").fill("Unsaved draft");

    let listReloads = 0;
    admin.on("request", (req) => { if (req.url().endsWith("/api/stores")) listReloads += 1; });
    await openStoreForm();
    await fillStore(addForm, {
      retailer: "ALDI", branch: "Queens Browser Branch", street: "1 Browser Way",
      city: "Queens", state: "ny", zip: "11101", latitude: "40.7447", longitude: "-73.9485",
    });
    await addForm.getByRole("button", { name: "Add store" }).click();
    await visible(main(admin).getByText(/Added store \d+: ALDI — Queens Browser Branch, 1 Browser Way, Queens, NY 11101\./));
    await visible(main(admin).getByText("All stores (5)"));
    assert.equal(listReloads, 1, "The full store list was fetched again");
    assert.equal(await addForm.getByLabel("Street").inputValue(), "", "The add form cleared");
    assert.equal(await editor(101).getByLabel("Branch name (optional)").inputValue(), "Unsaved draft");
  });

  let newId;

  await check("saving one edit closes only its own form", async () => {
    const newRow = main(admin).getByRole("button", { name: /Edit store \d+, ALDI — Queens Browser Branch/ });
    newId = Number((await newRow.getAttribute("aria-label")).match(/Edit store (\d+)/)[1]);
    await newRow.click();
    await fillStore(editor(newId), { branch: "Long Island City", latitude: "", longitude: "" });
    await editor(newId).getByRole("button", { name: "Save changes" }).click();
    await visible(main(admin).getByText(/Saved store \d+: ALDI — Long Island City/));
    await visible(main(admin).getByRole("link", { name: "ALDI — Long Island City" }));
    assert.equal(await editor(newId).count(), 0, "The saved form closed");
    assert.equal(await editor(101).getByLabel("Branch name (optional)").inputValue(), "Unsaved draft");
    await editor(101).getByRole("button", { name: "Cancel" }).click();
    assert.equal(await editor(101).count(), 0);
  });

  await check("a duplicate address shows the 409 message on the form and Home", async () => {
    await openStoreForm();
    await fillStore(addForm, { retailer: "ALDI", street: "1 browser way", city: "QUEENS", state: "NY", zip: "11101" });
    await addForm.getByRole("button", { name: "Add store" }).click();
    await visible(main(admin).getByText("This retailer already has a store at that address"));
    await nav(admin, "Home").click();
    await visible(main(admin).getByText("This retailer already has a store at that address"));
    await nav(admin, "Manage stores").click();
    await visible(main(admin).getByText("This retailer already has a store at that address"));
    await openStoreForm();
    await visible(addForm.getByRole("button", { name: "Add store" }));
  });

  let secondId;
  await check("a slow older list refresh never overwrites a newer one", async () => {
    await openStoreForm();
    await fillStore(addForm, { retailer: "Target", street: "2 Browser Way", city: "Queens", state: "NY", zip: "11102" });
    await addForm.getByRole("button", { name: "Add store" }).click();
    const secondRow = main(admin).getByRole("button", { name: /Edit store \d+, Target$/ });
    await visible(secondRow);
    secondId = Number((await secondRow.getAttribute("aria-label")).match(/Edit store (\d+)/)[1]);
    await checkRefreshOrder("First save", "Second save", false);
  });

  async function checkRefreshOrder(firstName, secondName, failNewest) {
    let refreshes = 0;
    const fetched = Promise.withResolvers();
    const released = Promise.withResolvers();
    await admin.route("**/api/stores", async (route) => {
      refreshes += 1;
      if (refreshes === 1) {
        const response = await route.fetch();
        fetched.resolve();
        await released.promise;
        return route.fulfill({ response });
      }
      return failNewest
        ? route.fulfill({ status: 503, json: { error: "Unavailable" } })
        : route.continue();
    });

    try {
      await main(admin).getByRole("button", { name: new RegExp(`^Edit store ${newId},`) }).click();
      await main(admin).getByRole("button", { name: new RegExp(`^Edit store ${secondId},`) }).click();
      const previousSecondName = await editor(secondId).getByLabel("Branch name (optional)").inputValue();
      await fillStore(editor(newId), { branch: firstName });
      await fillStore(editor(secondId), { branch: secondName });

      await editor(newId).getByRole("button", { name: "Save changes" }).click();
      await fetched.promise;
      await editor(secondId).getByRole("button", { name: "Save changes" }).click();
      const secondNotice = main(admin).getByText(`Saved store ${secondId}: Target — ${secondName}`, { exact: false });
      const warning = main(admin).getByRole("alert").getByText("The store list could not be refreshed.", { exact: false });
      const secondLink = main(admin).getByRole("link", { name: `Target — ${secondName}`, exact: true });
      await visible(secondNotice);
      await visible(failNewest ? warning : secondLink);

      const olderResponse = admin.waitForResponse((res) => res.url().endsWith("/api/stores"));
      released.resolve();
      await (await olderResponse).finished();
      await admin.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.ok(await secondNotice.isVisible(), "The older response did not replace the latest save notice");
      if (failNewest) {
        assert.ok(await warning.isVisible(), "The older response did not clear the newer refresh failure");
        assert.ok(await main(admin).getByRole("link", { name: `Target — ${previousSecondName}`, exact: true }).isVisible());
        assert.equal(await main(admin).getByRole("link", { name: `ALDI — ${firstName}`, exact: true }).count(), 0);
      } else {
        assert.ok(await secondLink.isVisible(), "The older response did not overwrite the newer list");
      }
      assert.equal(refreshes, 2);
    } finally {
      released.resolve();
      await admin.unroute("**/api/stores");
    }
  }

  await check("the public lookup shows the edited store", async () => {
    await admin.goto(origin + "/stores?search=first%20save");
    await visible(main(admin).getByText("1 store match"));
    await main(admin).getByRole("link", { name: "ALDI — First save" }).click();
    await visible(main(admin).getByText("No prices have been recorded at this store yet."));
    if (process.env.STORE_SCREENSHOT_DIR) {
      await admin.goto(origin + "/admin/stores");
      await main(admin).getByRole("button", { name: /^Edit store 102,/ }).click();
      await admin.screenshot({ path: resolve(process.env.STORE_SCREENSHOT_DIR, "manage-stores.png"), fullPage: true });
    }
  });

  await check("an older successful refresh never clears the newer refresh failure", async () => {
    if (new URL(admin.url()).pathname !== "/admin/stores") {
      await nav(admin, "Admin workspace").click();
      await nav(admin, "Manage stores").click();
    }
    await visible(main(admin).getByRole("link", { name: "ALDI — First save" }));
    await checkRefreshOrder("First save with refresh held", "Second save with refresh failure", true);
  });

  const branch = "Integrated Branch";
  const correctedBranch = "Integrated Branch East";
  const productName = "Integrated Oat Bar";
  const correctedProduct = "Integrated Oat Bars";
  let storeHref;

  await check("a pending store add survives navigation and becomes a public price option", async () => {
    const writeSeen = Promise.withResolvers();
    const releaseWrite = Promise.withResolvers();
    const url = "**/api/admin/stores";
    await admin.route(url, async (route) => {
      writeSeen.resolve();
      await releaseWrite.promise;
      await route.continue();
    }, { times: 1 });
    try {
      await openStoreForm();
      await fillStore(addForm, { retailer: "ALDI", branch, street: "3 Browser Way", city: "Queens", state: "NY", zip: "11103" });
      await addForm.getByRole("button", { name: "Add store" }).click();
      await writeSeen.promise;
      await nav(admin, "Home").click();
      await nav(admin, "Manage stores").click();
      await visible(heading(admin, "Manage stores"));
      const submit = addForm.getByRole("button", { name: "Add store" });
      await visible(submit);
      assert.ok(await submit.isDisabled(), "The reopened form cannot submit while the original save is pending");
      await visible(main(admin).getByText("Saving store…", { exact: true }));

      const added = main(admin).getByRole("link", { name: `ALDI — ${branch}`, exact: true });
      releaseWrite.resolve();
      await visible(added);
      storeHref = await added.getAttribute("href");
      await visible(main(admin).getByText(/Added store \d+: ALDI — Integrated Branch,/));
      assert.equal(await added.count(), 1);
      await nav(admin, "Home").click();
      await visible(main(admin).getByText(/Added store \d+: ALDI — Integrated Branch,/));
      await nav(admin, "Prices").click();
      const selected = main(admin).getByRole("combobox", { name: "Store", exact: true });
      await visible(selected);
      const id = storeHref.split("/").at(-1);
      assert.match(await selected.locator(`option[value="${id}"]`).textContent(), /ALDI.*Integrated Branch.*3 Browser Way/);
    } finally {
      releaseWrite.resolve();
      await admin.unroute(url);
    }
  });

  await check("a price at the new store appears in both public views and survives metadata corrections", async () => {
    const storeId = Number(storeHref.split("/").at(-1));
    await nav(admin, "Manage products").click();
    await button(admin, "New product").click();
    const fields = main(admin).locator("form.admin-form");
    await fields.getByLabel("Name").fill(productName);
    await fields.getByLabel("Package size").fill("3.25");
    await fields.getByLabel("Unit").fill("oz");
    await fields.getByLabel("Category").fill("Pantry");
    await button(admin, "Add product").click();
    const createdProduct = main(admin).getByRole("link", { name: productName, exact: true });
    await visible(createdProduct);
    const productHref = await createdProduct.getAttribute("href");
    const productId = Number(productHref.split("/").at(-1));

    await nav(admin, "Prices").click();
    await main(admin).getByRole("combobox", { name: "Product", exact: true }).selectOption(String(productId));
    await main(admin).getByRole("combobox", { name: "Store", exact: true }).selectOption(String(storeId));
    await main(admin).getByRole("textbox", { name: "Price ($)", exact: true }).fill("7.34");
    const [response] = await Promise.all([
      admin.waitForResponse((res) => res.url().endsWith("/api/admin/prices") && res.request().method() === "POST"),
      button(admin, "Record price").click(),
    ]);
    assert.equal(response.status(), 201);
    const record = await response.json();
    assert.deepEqual([record.product_id, record.store_id, record.price], [productId, storeId, "7.34"]);
    const { rows: [administrator] } = await pool.query('SELECT user_id FROM "User" WHERE email = $1', [accounts.morgan.email]);
    assert.equal(record.user_id, administrator.user_id);
    await visible(main(admin).getByText("Price recorded.", { exact: true }));

    const publicPrice = (text) => main(visitor).locator("tbody tr").filter({ hasText: "$7.34" }).filter({ hasText: text });
    await visitor.goto(origin + productHref);
    await visible(heading(visitor, productName));
    await visible(publicPrice(branch));
    await visitor.goto(origin + storeHref);
    await visible(heading(visitor, `ALDI — ${branch}`));
    await visible(publicPrice(productName));

    await nav(admin, "Manage stores").click();
    await main(admin).getByRole("button", { name: `Edit store ${storeId}, ALDI — ${branch}`, exact: true }).click();
    await fillStore(editor(storeId), { branch: correctedBranch });
    await editor(storeId).getByRole("button", { name: "Save changes" }).click();
    const correctedStoreLink = main(admin).getByRole("link", { name: `ALDI — ${correctedBranch}`, exact: true });
    await visible(correctedStoreLink);
    assert.equal(await correctedStoreLink.getAttribute("href"), storeHref);

    await nav(admin, "Manage products").click();
    await button(admin, `Edit ${productName}`).click();
    await fields.getByLabel("Name").fill(correctedProduct);
    await button(admin, "Save changes").click();
    const correctedProductLink = main(admin).getByRole("link", { name: correctedProduct, exact: true });
    await visible(correctedProductLink);
    assert.equal(await correctedProductLink.getAttribute("href"), productHref);

    await visitor.goto(origin + productHref);
    await visible(heading(visitor, correctedProduct));
    await visible(publicPrice(correctedBranch));
    await visitor.goto(origin + storeHref);
    await visible(heading(visitor, `ALDI — ${correctedBranch}`));
    await visible(publicPrice(correctedProduct));
    const { rows: [persisted] } = await pool.query(
      "SELECT product_id, store_id, user_id, price FROM PriceRecord WHERE price_record_id = $1", [record.price_record_id],
    );
    assert.deepEqual(persisted, { product_id: productId, store_id: storeId, user_id: administrator.user_id, price: "7.34" });
  });

  await check("a late store save stays scoped to the administrator after an account switch", async () => {
    await nav(admin, "Manage stores").click();
    await openStoreForm();
    await fillStore(addForm, { retailer: "ALDI", branch: "Previous account", street: "4 Browser Way", city: "Queens", state: "NY", zip: "11104" });
    const committed = Promise.withResolvers();
    const release = Promise.withResolvers();
    const url = "**/api/admin/stores";
    await admin.route(url, async (route) => {
      const response = await route.fetch();
      committed.resolve(response.status());
      await release.promise;
      await route.fulfill({ response });
    }, { times: 1 });
    const logout = admin.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "Log out", exact: true });
    try {
      await addForm.getByRole("button", { name: "Add store" }).click();
      assert.equal(await committed.promise, 201);
      await logout.click();
      await admin.waitForURL(origin + "/products");
      await signIn(accounts.alex, admin);
      await admin.waitForURL(origin + "/customer");
      const olderResponse = admin.waitForResponse((res) => res.url().endsWith("/api/admin/stores"));
      release.resolve();
      await (await olderResponse).finished();
      assert.equal(await main(admin).getByText(/Added store \d+: ALDI — Previous account/).count(), 0);

      const { csrfToken } = await (await admin.request.get(origin + "/api/auth/me")).json();
      for (const resource of ["stores", "products", "prices"]) {
        const path = `${origin}/api/admin/${resource}`;
        assert.equal((await visitor.request.post(path, { data: {} })).status(), 401);
        assert.equal((await admin.request.post(path, { data: {}, headers: { "X-CSRF-Token": csrfToken } })).status(), 403);
      }

      await logout.click();
      await admin.waitForURL(origin + "/products");
      await signIn(accounts.morgan, admin);
      await admin.waitForURL(origin + "/admin");
      assert.equal(await main(admin).getByText(/Added store \d+: ALDI — Previous account/).count(), 0);
      await nav(admin, "Manage stores").click();
      await visible(main(admin).getByRole("link", { name: "ALDI — Previous account", exact: true }));
      await openStoreForm();
      assert.ok(await addForm.getByRole("button", { name: "Add store" }).isEnabled());
    } finally {
      release.resolve();
      await admin.unroute(url);
    }
  });

  assert.deepEqual(pageErrors, [], "No page JavaScript errors");
  console.log("Store browser scenario count:", passed);
} catch (error) {
  const source = error.stack?.split("\n").find((line) => line.includes("/frontend/test/stores-browser.mjs:"));
  console.error("FAIL", activeCase, "-", error.message.split("\n")[0], source?.trim() ?? "");
  process.exitCode = 1;
} finally {
  // The isolated runner discards the whole PostgreSQL cluster.
  await Promise.allSettled([browser?.close(), ...servers.map((server) => server.stop())]);
  await pool.end();
}
