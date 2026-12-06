// Chromium checks for store lookup (UC04) and store management (UC14).
// Run from backend/ through test/run-isolated-auth.sh --browser, which
// supplies a disposable database with migration 08 and the demo passwords.

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { setTimeout } from "node:timers/promises";
import { assertIsolatedDatabase, assertPortsFree } from "../../backend/test/isolation.js";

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
// Streets of the stores this test adds; cleanup removes only these.
const CREATED_STREETS = ["1 Browser Way", "2 Browser Way"];
const servers = [];
const pageErrors = [];
let browser;
let databaseVerified = false;
let passed = 0;
let activeCase = "startup";

function startNode(args, cwd, variables) {
  const child = spawn(process.execPath, args, { cwd, env: variables, stdio: "ignore" });
  servers.push({ child, exited: once(child, "exit") });
}

async function waitForHttp(url) {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    if (await fetch(url).then((res) => res.ok, () => false)) return;
    await setTimeout(50);
  }
  assert.fail(`${url} did not start`);
}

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
const heading = (page, name) => main(page).getByRole("heading", { level: 2, name, exact: true });
const visible = (locator) => locator.waitFor({ state: "visible" });

async function signIn(account) {
  const page = await newPage();
  await page.goto(origin + "/login");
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
  databaseVerified = true;
  await assertPortsFree([BACKEND_PORT, FRONTEND_PORT]);

  // The Vite proxy sends /api to port 3001, so the backend must use it.
  startNode(["src/server.js"], backendDir, { ...env, PORT: String(BACKEND_PORT) });
  startNode(
    ["node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", String(FRONTEND_PORT), "--strictPort"],
    frontendDir,
    env,
  );
  await Promise.all([waitForHttp(`http://127.0.0.1:${BACKEND_PORT}/api/health/db`), waitForHttp(origin)]);
  browser = await chromium.launch({ headless: true });
  const visitor = await newPage();

  await check("anonymous lookup filters by city and state (Q18) and keeps filters in the URL", async () => {
    await visitor.goto(origin + "/products");
    await visitor.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Stores", exact: true }).click();
    await visible(heading(visitor, "Stores"));
    await visible(main(visitor).getByText("4 stores", { exact: true }));
    await main(visitor).getByLabel("City").fill("albany");
    await main(visitor).getByLabel("State").fill("ny");
    await main(visitor).getByRole("button", { name: "Find stores" }).click();
    await visible(main(visitor).getByText("3 stores match"));
    assert.match(visitor.url(), /city=albany/);
  });

  await check("retailer filter and empty results", async () => {
    await main(visitor).getByRole("button", { name: "Clear" }).click();
    await main(visitor).getByLabel("Retailer").selectOption({ label: "Walmart (2 stores)" });
    await main(visitor).getByRole("button", { name: "Find stores" }).click();
    await visible(main(visitor).getByText("2 stores match"));
    await main(visitor).getByLabel("Search").fill("nowhere-xyz");
    await main(visitor).getByRole("button", { name: "Find stores" }).click();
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
  const addForm = main(admin).locator("form.store-form").first();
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

  await check("a duplicate address shows the 409 message", async () => {
    await fillStore(addForm, { retailer: "ALDI", street: "1 browser way", city: "QUEENS", state: "NY", zip: "11101" });
    await addForm.getByRole("button", { name: "Add store" }).click();
    await visible(main(admin).getByText("This retailer already has a store at that address"));
  });

  let newId;

  await check("saving one edit closes only its own form", async () => {
    const newRow = main(admin).getByRole("button", { name: /Edit store \d+, ALDI — Queens Browser Branch/ });
    newId = Number((await newRow.getAttribute("aria-label")).match(/Edit store (\d+)/)[1]);
    await newRow.click();
    await fillStore(editor(newId), { branch: "Long Island City", latitude: "", longitude: "" });
    await editor(newId).getByRole("button", { name: "Save changes" }).click();
    await visible(main(admin).getByText(/Saved store \d+: ALDI — Long Island City/));
    assert.equal(await editor(newId).count(), 0, "The saved form closed");
    assert.equal(await editor(101).getByLabel("Branch name (optional)").inputValue(), "Unsaved draft");
    await editor(101).getByRole("button", { name: "Cancel" }).click();
    assert.equal(await editor(101).count(), 0);
  });

  await check("a slow older list refresh never overwrites a newer one", async () => {
    await fillStore(addForm, { retailer: "Target", street: "2 Browser Way", city: "Queens", state: "NY", zip: "11102" });
    await addForm.getByRole("button", { name: "Add store" }).click();
    const secondRow = main(admin).getByRole("button", { name: /Edit store \d+, Target$/ });
    await visible(secondRow);
    const secondId = Number((await secondRow.getAttribute("aria-label")).match(/Edit store (\d+)/)[1]);

    // Hold the first refresh's response, which is fetched before the second
    // save, until the second refresh has been applied; then deliver it.
    let refreshes = 0;
    let firstFetched;
    let releaseFirst;
    const fetched = new Promise((resolve) => { firstFetched = resolve; });
    const released = new Promise((resolve) => { releaseFirst = resolve; });
    await admin.route("**/api/stores", async (route) => {
      refreshes += 1;
      if (refreshes !== 1) return route.continue();
      const response = await route.fetch();
      firstFetched();
      await released;
      await route.fulfill({ response });
    });

    try {
      await main(admin).getByRole("button", { name: `Edit store ${newId}, ALDI — Long Island City` }).click();
      await main(admin).getByRole("button", { name: `Edit store ${secondId}, Target` }).click();
      await fillStore(editor(newId), { branch: "First save" });
      await fillStore(editor(secondId), { branch: "Second save" });

      await editor(newId).getByRole("button", { name: "Save changes" }).click();
      await fetched;
      await editor(secondId).getByRole("button", { name: "Save changes" }).click();
      await visible(main(admin).getByText(/Saved store \d+: Target — Second save/));
      await visible(main(admin).getByRole("link", { name: "Target — Second save" }));

      const olderResponse = admin.waitForResponse((res) => res.url().endsWith("/api/stores"));
      releaseFirst();
      await olderResponse;
      await visible(main(admin).getByText(/Saved store \d+: ALDI — First save/));
      await visible(main(admin).getByRole("link", { name: "Target — Second save" }));
      assert.equal(await main(admin).getByRole("link", { name: "Target", exact: true }).count(), 0,
        "The older list, without the second save, was not applied");
      assert.equal(refreshes, 2);
    } finally {
      releaseFirst();
      await admin.unroute("**/api/stores");
    }
  });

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

  assert.deepEqual(pageErrors, [], "No page JavaScript errors");
  console.log("Store browser scenario count:", passed);
} catch (error) {
  console.error("FAIL", activeCase, "-", error.message.split("\n")[0]);
  process.exitCode = 1;
} finally {
  if (databaseVerified) {
    await pool.query("DELETE FROM Store WHERE store_id > 104 AND street = ANY($1::text[])", [CREATED_STREETS])
      .catch(() => {});
  }
  await browser?.close();
  for (const server of servers) {
    server.child.kill();
    await server.exited;
  }
  await pool.end();
}
