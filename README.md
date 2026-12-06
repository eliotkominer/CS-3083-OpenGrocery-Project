# OpenGrocery

OpenGrocery is a two-person grocery price comparison project for NYU Tandon's **CS-UY 3083, Introduction to Databases, Fall 2026**. A shopper should be able to answer two questions: “Which branch has the lowest recorded price for this product?” and “Where can I buy everything on my list for the lowest total?”

## Project status

The team submitted the ER design in Part 1 and the relational design, PostgreSQL scripts, and sample queries in Part 2. Part 3, the web application, is in progress and due December 8, 2026. The prices and stores in the seed are fictional.

Working features include public product search and price comparison, customer registration and login, role-specific home pages, private shopping lists, and administrator reports, price management, and product management. The browser restores sign-in state from the API and PostgreSQL-backed session. See the [implementation agreement](docs/part3-implementation-plan.md).

## Database and application

The Part 2 design has seven tables. `Retailer` and `Store` distinguish a chain from a branch. `Product` describes a particular package. `PriceRecord` keeps dated observations for a product at a branch. `"User"`, `ShoppingList`, and `ShoppingListItem` connect owners to lists and products to requested quantities. Part 3 may add small, agreed schema improvements to these tables.

The stack is React with JavaScript, HTML, and CSS in the browser, an Express API on Node.js, and PostgreSQL. Public registration creates customers. Administrator provisioning is a separate workflow. The full feature scope is tracked in the [use cases](docs/use-cases.md).

## Where to start

| Location                                                                      | Contents                                                               |
| ----------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| [database/](database/)                                                        | Submitted PostgreSQL schema, demonstration data, and Q01–Q18           |
| [Project context](docs/project-context.md)                                    | ER design, SQL constraints, sample data, and course requirements       |
| [Use cases](docs/use-cases.md)                                                | Agreed features and their connections to the Part 2 queries          |
| [Work plan](docs/work-plan.md) and [progress report](docs/progress-report.md) | Agreed split and dates, and the November checkpoint evidence sheet     |
| [Evaluation](docs/evaluation.md) and [file inventory](docs/file-inventory.md) | Checks to run before the demo and an index of project files            |

## Local setup

For a fresh PostgreSQL 16 database, run the [table definitions](database/01_create_tables.sql), [demonstration data](database/02_insert_data.sql), [Part 3 schema changes](database/04_part3_schema_changes.sql), and [authentication schema](database/05_authentication_schema.sql) in order. Provision the demo accounts with migration `06` as described below, then use `psql -X -w -v ON_ERROR_STOP=1 -f database/07_authentication_hardening.sql` with the intended database connection. Before updating an existing database, audit its account emails against the [API email format](backend/src/validation.js), back it up, and apply only pending steps in order. The [example queries](database/03_queries_and_results.sql) can run after the data is loaded.

Copy [backend/.env.example](backend/.env.example) to `backend/.env` and set the PostgreSQL connection values and a stable random `SESSION_SECRET`. From `backend/`, run `npm ci` and `npm run dev`. From `frontend/`, run `npm ci` and `npm run dev`. If HTTPS terminates at a reverse proxy, set `TRUST_PROXY` to that proxy's trusted address or subnet and have the proxy set `X-Forwarded-Proto` from the actual connection protocol.

Serve the browser and `/api` from the same origin, as the Vite proxy does locally. The browser API client obtains a session-bound CSRF token automatically and sends it as `X-CSRF-Token` on writes. Clients calling the API directly should first obtain a token and keep the corresponding cookie. [Authentication API contract](docs/shared-technical-contract.md#2-login-and-sign-up-api-responses)

### Provision demonstration accounts

The seeded customer accounts are Alex (`301`) and Jordan (`302`). Morgan (`304`) is the seeded administrator. Use the seed's email addresses with the matching passwords from the team's private password manager.

1. Back up an existing database before provisioning. Use the database connection in `backend/.env`.
2. In `backend/`, create the ignored file `.env.demo` with mode `0600`. In a local editor, set `DEMO_ALEX_PASSWORD`, `DEMO_JORDAN_PASSWORD`, and `DEMO_MORGAN_PASSWORD` from the team password manager. For the first setup, generate three separate random passwords that are each at least 15 characters and at most 72 UTF-8 bytes. Store the account details in the password manager and share access privately.
3. From `backend/`, run `node --env-file=.env.demo scripts/provisionDemoAccounts.js`. The script validates and hashes the passwords, then runs [migration 06](database/06_demo_accounts.sql) with bound hashes. All three original placeholders must be eligible for the transaction to commit.

### Verify authentication and administrator management

From the repository root, run `bash backend/test/run-isolated-auth.sh` with Node.js 26, PostgreSQL 16 tools, OpenSSL, both packages installed, and the private demo file in place. The harness creates and discards its own PostgreSQL database. It runs fresh setup, Q01–Q18, migration checks, and the authentication and administrator API suites. Set `DEMO_ENV_FILE` to an absolute path to use a different private demo file.

For the browser run, stop local servers using ports 3001 and 5178, then install Playwright into a private temporary directory. Use the isolated harness so the browser tests can safely inject database errors.

```sh
test_tools=$(mktemp -d)
npm install --prefix "$test_tools" --no-save playwright
"$test_tools/node_modules/.bin/playwright" install chromium
PLAYWRIGHT_MODULE="$test_tools/node_modules/playwright" bash backend/test/run-isolated-auth.sh --browser
```

The browser option runs both Chromium suites. Set `ADMIN_SCREENSHOT_DIR` to a local directory to capture the administrator screenshots. Run `npm run lint` and `npm run build` from `frontend/` for the separate code and build checks. See [evaluation](docs/evaluation.md) for scenarios, test counts, and environment details.

### Demonstrate authentication

1. Open the frontend URL printed by Vite. Browse products and compare a product while signed out. Open `/lists` directly to see the login redirect.
2. Register a new customer through **Register**. Successful automatic sign-in opens the customer home. **Manage shopping lists** opens an empty list overview. If session persistence fails after account creation, the login page confirms that the account was created and lets the customer sign in.
3. Log out. Sign in as Alex or Jordan using the private demo credentials to view existing lists and compare store totals. Use separate browser profiles to demonstrate independent sessions and cross-owner access controls.
4. Sign in as Morgan to open the administrator home and **Reports**. Refresh to demonstrate session restoration. **Log out** returns to the public catalog.

The [browser route table](docs/shared-technical-contract.md#10-browser-authentication) lists access requirements. From the repository root, run `node --test --test-isolation=none frontend/test/auth-rules.test.js` for the redirect and password-boundary checks.

### Demonstrate administrator management

From Morgan's home, open **Prices** to record a price for a selected package and branch. Leave the date blank to record the current database time. The same page shows attributed observations, unattributed observations, and packages with no recorded price. The product link opens the public latest-price comparison. A correction is a new observation.

Open **Manage products** to add a package or use **Edit** to correct an existing package. Each save reloads the full product list. Create a new product for a materially different package so earlier prices and shopping-list items keep their original meaning. See the [administrator API contract](docs/shared-technical-contract.md#11-administrator-price-and-product-management) and [SQL report](docs/use-case-report.md#uc11--administrator-adds-a-price-observation).

The team keeps course PDFs in its external course folder.
