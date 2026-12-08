# OpenGrocery

OpenGrocery is a two-person grocery price comparison project for NYU Tandon's **CS-UY 3083, Introduction to Databases, Fall 2026**. A shopper should be able to answer two questions: “Which branch has the lowest recorded price for this product?” and “Where can I buy everything on my list for the lowest total?”

## Project status

The team submitted the ER design in Part 1 and the relational design, PostgreSQL scripts, and sample queries in Part 2. Part 3, the web application, is complete and due December 8, 2026. The prices and stores in the seed are fictional.

The application supports public product search, price comparison, store lookup, and price history for a package at an individual branch. Customers can manage private shopping lists and compare basket totals. The administrator workspace includes product and store inventories, price entry and inspection, and reports. The browser restores sign-in state from the API and PostgreSQL-backed session. See the [implementation agreement](docs/part3-implementation-plan.md) and [redesign plan](docs/redesign-plan.md).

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
| [Use-case report](docs/use-case-report.md)                                    | The SQL each use case runs, its inputs, access checks, and results     |
| [Contribution summary](docs/contribution-summary.md)                          | Who built what                                                         |

## Local setup

For a fresh PostgreSQL 16 database, run the [table definitions](database/01_create_tables.sql), [demonstration data](database/02_insert_data.sql), [Part 3 schema changes](database/04_part3_schema_changes.sql), and [authentication schema](database/05_authentication_schema.sql) in order. Provision the demo accounts with migration `06` as described below, then apply [migration 07](database/07_authentication_hardening.sql) and [migration 08](database/08_store_address_uniqueness.sql), in that order, using `psql -X -w -v ON_ERROR_STOP=1 -f <script>` with the intended database connection. Before updating an existing database, back it up and apply only pending migrations. Audit account emails against the [API email format](backend/src/validation.js) before applying `07`. Run the [Q01–Q18 example queries](database/03_queries_and_results.sql) after loading the data.

Copy [backend/.env.example](backend/.env.example) to `backend/.env` and set the PostgreSQL connection values and a stable random `SESSION_SECRET`. From `backend/`, run `npm ci` and `npm run dev`. From `frontend/`, run `npm ci` and `npm run dev`. If HTTPS terminates at a reverse proxy, set `TRUST_PROXY` to that proxy's trusted address or subnet and have the proxy set `X-Forwarded-Proto` from the actual connection protocol.

Serve the browser and `/api` from the same origin, as the Vite proxy does locally. The browser API client obtains a session-bound CSRF token automatically and sends it as `X-CSRF-Token` on writes. Clients calling the API directly should first obtain a token and keep the corresponding cookie. [Authentication API contract](docs/shared-technical-contract.md#2-login-and-sign-up-api-responses)

### Provision demonstration accounts

The seeded customer accounts are Alex (`301`) and Jordan (`302`). Morgan (`304`) is the seeded administrator. Use the seed's email addresses with the matching passwords from the team's private password manager.

1. Back up an existing database before provisioning. Use the database connection in `backend/.env`.
2. In `backend/`, create the ignored file `.env.demo` with mode `0600`. In a local editor, set `DEMO_ALEX_PASSWORD`, `DEMO_JORDAN_PASSWORD`, and `DEMO_MORGAN_PASSWORD` from the team password manager. For the first setup, generate three separate random passwords that are each at least 15 characters and at most 72 UTF-8 bytes. Store the account details in the password manager and share access privately.
3. From `backend/`, run `node --env-file=.env.demo scripts/provisionDemoAccounts.js`. The script validates and hashes the passwords, then runs [migration 06](database/06_demo_accounts.sql) with bound hashes. All three original placeholders must be eligible for the transaction to commit.

### Apply migration 08 to an existing database

Run these steps from the repository root after approval. Confirm that the connection targets the intended development database, `session_expiry_type` is `timestamp with time zone` from migration `07`, and `existing_address_index` is empty. Pause application writes until verification is complete. Use the same explicit connection for each command, with credentials supplied privately. Replace the example host, port, and role with the intended settings.

```sh
unset PGHOSTADDR PGSERVICE
migration_connection='host=127.0.0.1 port=5432 dbname=opengrocery_dev user=YOUR_DB_ROLE'
psql -X -w -v ON_ERROR_STOP=1 "$migration_connection" -c "
  SELECT current_database(), current_user, inet_server_addr(), inet_server_port(),
    (SELECT data_type FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'session' AND column_name = 'expire') AS session_expiry_type,
    to_regclass('public.store_address_unique') AS existing_address_index;
"
```

Create a restricted backup and verify that its archive can be read. Keep the archive and the reference snapshots below in the ignored `backups/` directory. Continue only if each command succeeds.

```sh
umask 077
mkdir -p backups
migration_prefix="backups/pre-08-$(date +%Y%m%dT%H%M%S)"
pg_dump -w -Fc --dbname="$migration_connection" --file="$migration_prefix.dump" &&
pg_restore --list "$migration_prefix.dump" > /dev/null
```

In `psql -X -w -v ON_ERROR_STOP=1 "$migration_connection"`, audit the address key using the same expressions as the migration. The query must return zero rows. If it returns duplicates, review the reported store IDs and any price references before deciding how to correct the underlying data.

```sql
SELECT retailer_id, array_agg(store_id ORDER BY store_id) AS store_ids
FROM Store
GROUP BY retailer_id, lower(btrim(street)), lower(btrim(city)),
  upper(btrim(state)), btrim(zip_code)
HAVING count(*) > 1;
```

Use the following snapshot before and after applying the migration to verify that store rows and price references match. A newly created index must be valid and unique. If application or verification fails, keep writes paused and review the reported error and backup.

```sh
snapshot_store_references() {
  psql -X -qAtw -v ON_ERROR_STOP=1 "$migration_connection" \
    -c 'SELECT row_to_json(s) FROM Store AS s ORDER BY store_id;' \
    -c 'SELECT price_record_id, store_id FROM PriceRecord ORDER BY price_record_id;'
}

snapshot_store_references > "$migration_prefix.before" &&
psql -X -w -v ON_ERROR_STOP=1 "$migration_connection" -f database/08_store_address_uniqueness.sql &&
psql -X -w -v ON_ERROR_STOP=1 "$migration_connection" -c "
  SELECT indisvalid, indisunique, pg_get_indexdef(indexrelid)
  FROM pg_index WHERE indexrelid = 'public.store_address_unique'::regclass;
" &&
snapshot_store_references > "$migration_prefix.after" &&
cmp "$migration_prefix.before" "$migration_prefix.after"
```

### Back up and restore the final database

The submitted backup is a plain SQL file with the structure and data of the final database. It leaves out stored login sessions. Ownership and privileges are omitted so it restores under any role. Backups stay in the ignored `backups/` directory, because they include the demonstration accounts' password hashes; hand the file in with the submission rather than committing it.

Create each backup as a new file that only your user can read. `umask 077` makes `pg_dump` create the file with mode `0600`, and the `-e` check refuses to reuse an existing file, which would keep its old permissions:

```sh
mkdir -p backups
backup="backups/opengrocery-final-$(date +%Y%m%dT%H%M%S).sql"
if [ -e "$backup" ]; then echo "$backup already exists" >&2; else
  (umask 077 && pg_dump --no-owner --no-privileges --exclude-table-data=session \
    -d opengrocery_dev -f "$backup")
fi
```

To restore it, create an empty database and load the file, stopping at the first error:

```sh
createdb opengrocery_restore
psql -X -v ON_ERROR_STOP=1 -d opengrocery_restore -f backups/opengrocery-final-YYYYMMDD.sql
```

To run the application on the restored database:

1. Install both packages as in [Local setup](#local-setup).
2. Copy `backend/.env.example` to `backend/.env`. Set `PGDATABASE=opengrocery_restore`, plus the host, port, user and password of the role that owns the restored database. Set `SESSION_SECRET` to a long random string.
3. Start the backend and frontend as in [Local setup](#local-setup). The restore already contains the empty `session` table and every migration through `08`, so do not run the migration files or the provisioning script again.
4. Sign in with the demonstration accounts: customers `alex@example.invalid` and `jordan@example.invalid`, and administrator `admin@example.invalid`. The backup keeps their password hashes, so their passwords are the ones the team shares privately with the submission. They are never stored in the repository. New customers can also register from the app.

The December 8 backup was restored this way into a separate PostgreSQL cluster. Every table's row count, the price rows, and the index and constraint counts matched the source: 3 retailers, 4 stores, 12 products, 4 users, 3 lists with 10 items, 37 price observations, 11 indexes and 53 constraints. The application then ran on the restored copy: a demonstration customer logged in, created a list that received the next generated ID, and loaded price comparisons.

### Verify authentication and administrator management

From the repository root, run `bash backend/test/run-isolated-auth.sh` with Node.js 26, PostgreSQL 16 tools, OpenSSL, both packages installed, and the private demo file in place. The harness checks test isolation, creates a disposable PostgreSQL cluster, applies migrations through `08`, runs Q01–Q18, and runs the authentication, store, branch price history, and administrator API suites. Set `DEMO_ENV_FILE` to an absolute path to use a different private demo file.

For the browser run, stop local servers using ports 3001, 5178, and 5179, then install Playwright into a private temporary directory. Use the isolated harness so the browser tests can safely inject database errors.

```sh
test_tools=$(mktemp -d)
npm install --prefix "$test_tools" --no-save playwright
"$test_tools/node_modules/.bin/playwright" install chromium
PLAYWRIGHT_MODULE="$test_tools/node_modules/playwright" bash backend/test/run-isolated-auth.sh --browser
```

The browser option runs the authentication, administrator, and stores Chromium suites before the final administrator API suite. Set `ADMIN_SCREENSHOT_DIR` or `STORE_SCREENSHOT_DIR` to a private local directory to capture the corresponding screenshots. Run `npm run lint` and `npm run build` from `frontend/` for the separate code and build checks. See [evaluation](docs/evaluation.md) for scenarios, test counts, and environment details.

### Demonstrate authentication

1. Open the frontend URL printed by Vite. Browse products and compare a product while signed out. Open the Walmart history for Bananas to see two dated observations. Open `/lists` directly to see the login redirect.
2. Register a new customer through **Register**. Successful automatic sign-in opens the customer home. **Manage shopping lists** opens an empty list overview. If session persistence fails after account creation, the login page confirms that the account was created and lets the customer sign in.
3. Log out. Sign in as Alex or Jordan using the private demo credentials to view existing lists and compare store totals. Use separate browser profiles to demonstrate independent sessions and cross-owner access controls.
4. Sign in as Morgan to open the administrator home and **Reports**. Refresh to demonstrate session restoration. **Log out** returns to the public catalog.

The [browser route table](docs/shared-technical-contract.md#10-browser-authentication) lists access requirements. From the repository root, run `node --test --test-isolation=none frontend/test/auth-rules.test.js frontend/test/customer-actions.test.js` for the redirect, password-boundary, and customer Home session checks.

### Demonstrate administrator management

From Morgan's home, select **Record price** to record a price for a package and branch. Leave the date blank to record the current database time. Filter observations by product, branch, date, or attribution. The same page lists packages with no recorded price, and each product link opens the public latest-price comparison. Record a correction as a new observation.

Open **Manage products** and select **New product** to add a package, or use **Edit** on its inventory row to correct the details. Each save reloads the catalog. Create a new product for a materially different package so earlier prices and shopping-list items keep their original meaning. See the [administrator API contract](docs/shared-technical-contract.md#11-administrator-price-and-product-management) and [SQL report](docs/use-case-report.md#uc11--administrator-adds-a-price-observation).

Open **Manage stores** and select **New store**, or use **Edit** on the branch row. The public **Stores** page links to each branch's current prices and package histories. Store edits preserve the branch ID and its price references. See the [store API contract](docs/shared-technical-contract.md#12-stores-and-retailers).

The team keeps course PDFs in its external course folder.
