# OpenGrocery Part 3 — implementation agreement

Alp and Eliot agreed on scope and ownership on December 1, 2026. The revised authentication decisions were recorded on December 4. The December 6 update records the completed core workflows and the reassignment of public store lookup and administrator store management to Eliot.

**Checkpoint:** November 24, 2026, 11:59 pm ET (submitted). **Final:** December 8, 2026, 11:59 pm ET, unless the instructor announces changes.

## Shared structure

```text
project-opengrocery/
  frontend/             React + Vite, JavaScript
    src/components/     shared reusable components
    src/features/products/   Alp: catalog and prices
    src/features/lists/      Eliot: shopping lists and list comparison
    src/features/auth/       Alp: registration, login, logout, home pages
    src/features/stores/     Eliot: public store lookup and the shared store form
    src/features/admin/      Alp: price entry and inspection, product management; Eliot: reports and store management
    src/api/            requests to Express
  backend/              Node.js + Express
    src/routes/         HTTP routes by feature
    src/db/             PostgreSQL connection and query modules
    src/middleware/     session and authorization checks
    src/stores/         store input validation and shared SQL
  database/             submitted Part 2 SQL plus agreed Part 3 schema changes
  docs/                 project documentation and actual demo evidence
  README.md
  .gitignore
```

Use one GitHub repository. Create applications with officially documented framework tools. No ORM, Docker, TypeScript, or UI library required for the progress checkpoint. Each person runs their own local PostgreSQL with the submitted SQL scripts; passwords and local environment files are never committed.

## Completed by the checkpoint

- **Shared foundation** (both): React, Express, and PostgreSQL connected; PR #1.
- **Alp**: product catalog, search, and latest price comparison by store; PR #2.
- **Eliot**: read-only view of the seeded shopping lists, their products, and quantities; PR #3.

## Core scope and ownership

The [use-case list](use-cases.md#core-use-cases) records all 15 core features and their completion status.

**Alp**

- Customer registration, login, logout, and sessions
- Customer and administrator home pages and navigation
- Administrator price entry and inspection (UC11 and UC12)
- Administrator product creation and editing (UC13)

**Eliot**

- Making shopping lists private to each customer
- Creating, renaming, and deleting lists
- Adding, removing, and updating list items
- Comparing the total price of a shopping list across stores
- Administrator reports and statistics page (table or bar chart)
- Public store lookup (UC04) and administrator store creation and editing (UC14), reassigned from Alp on December 6

**Both**

- Proper error and success messages throughout the application, including an error on the home page when the previous action failed
- Small, necessary database schema improvements (see the database rules)
- Working demo accounts for both roles
- Integration, cross-review of each other's pull requests, and testing

### Scope rules agreed with this split

- **No unrestricted administrator registration.** Public registration creates customers only. Administrator accounts are provisioned (for example, a seeded demo administrator). The final report explains how this replaces the handout's second registration path.
- **Price history is never overwritten.** Administrators add new dated observations. A correction is a new observation, not an update or delete of an earlier record. The handout's "edit existing data" requirement is met by editing products and stores.
- **Customer ratings and comments** from the airline handout have no grocery equivalent and are out of scope.

## Documentation ownership

| Hand-in item | Owner |
| --- | --- |
| Database backup file (`pg_dump`, structure and data) | Alp |
| Setup instructions | Alp |
| File inventory | Alp |
| Evaluation | Eliot |
| Work plan and contribution summary | Eliot |
| Use-case report: SQL executed by each feature, with a brief explanation | Each person for their own features |

## API agreement

The [shared technical contract](shared-technical-contract.md) defines inputs, responses, and access. Store and retailer reads are public. Protected routes require the appropriate role. The browser connects to the API and database credentials stay with the backend.

| Method and route | Purpose | Owner | Status |
| --- | --- | --- | --- |
| GET /api/products | Browse and search catalog | Alp | Done |
| GET /api/products/:productId/prices | Current observed prices by store | Alp | Done |
| GET /api/stores, /api/stores/:storeId, /api/retailers | Public store lookup, latest prices by branch, and retailers | Eliot | Done |
| POST /api/auth/register | Customer registration and automatic sign-in with password login fallback | Alp | Done |
| POST /api/auth/login and /api/auth/logout | Password sign-in and sign-out | Alp | Done |
| GET /api/auth/me and /api/auth/csrf | Current user and session-bound token bootstrap | Alp | Done |
| GET /api/admin/prices | Attributed and unattributed observations and products with no prices | Alp | Done |
| POST /api/admin/prices | Add a dated price observation | Alp | Done |
| POST /api/admin/products; PATCH /api/admin/products/:productId | Add products and correct metadata | Alp | Done |
| POST /api/admin/stores; PATCH /api/admin/stores/:storeId | Add and edit stores | Eliot | Done |
| GET /api/admin/reports?from&to | Statistics for the reports page | Eliot | Done |
| GET /api/lists | The signed-in customer's lists | Eliot | Done |
| GET /api/lists/:listId | Items and quantities of an owned list | Eliot | Done |
| POST /api/lists; PATCH, DELETE /api/lists/:listId | Create, rename, delete an owned list | Eliot | Done |
| POST /api/lists/:listId/items; PATCH, DELETE /api/lists/:listId/items/:productId | Add, update, remove list items | Eliot | Done |
| GET /api/lists/:listId/compare | Complete list cost across stores, with coverage | Eliot | Done |

## Shared decisions

The [shared technical contract](shared-technical-contract.md) records the December 1 agreement and the December 4 authentication decisions. [Migration `04`](../database/04_part3_schema_changes.sql) provides the initial Part 3 schema changes. Authentication Phase 1 applied [migration `05`](../database/05_authentication_schema.sql) and added persistent sessions and customer registration. Phase 2 completed the remaining auth API, provisioned demo accounts with [migration `06`](../database/06_demo_accounts.sql), and removed development sign-in. Phase 3 completed the browser forms, session restoration, role-specific homes and navigation, and route guards. The [evaluation](evaluation.md) records the browser and API checks.

Authentication hardening requires a session-bound CSRF token before any API write. Administrator mutations also check the current database role. Registration preserves committed accounts when automatic sign-in fails. Migration `07` enforces the API's canonical email format and fixes absolute session expiry. [Migration 07](../database/07_authentication_hardening.sql) · [Hardening results](evaluation.md#authentication-hardening-results)

The price form gets products from the public catalog and branches from the public store endpoint. Administrator writes retain server-side role and CSRF checks. Branch edits keep store IDs stable so price history remains associated with the same branch. Migration `08` enforces the normalized store-address key within each retailer. See the [administrator API contract](shared-technical-contract.md#11-administrator-price-and-product-management) and [store contract](shared-technical-contract.md#12-stores-and-retailers).

## Database rules

Preserve the seven submitted tables: `retailer`, `store`, `product`, `"User"`, `shoppinglist`, `shoppinglistitem`, `pricerecord`. `Contains` is the ER relationship, not a SQL table. Small, necessary schema improvements are allowed, as the handout permits, when both teammates agree and the change is documented with its reason; the seed data must still load. Use `observed_at DESC, price_record_id DESC` to break ties in latest price observations. Compare identical packaged products at specific branches. Missing price is unknown, not zero. Count only stores with complete coverage when calculating list totals. Price records are append-only. Use parameterized SQL and enforce ownership/roles on the server.

## Milestones

### By December 3 — authentication and ownership foundation

- Alp: registration, login, logout, sessions, role-specific home pages, and working demo accounts.
- Eliot: lists scoped to the signed-in customer, built against the agreed session contents.
- Both: agreed schema changes applied and documented.

### December 5 target — remaining core features

- Alp: price entry and inspection, and product management. Implemented by December 6.
- Eliot: list and item create/update/delete, list price comparison, reports and statistics page.
- Both: error and success messages throughout; cross-review and merge each pull request.

### December 6–8 — testing, documentation, and demo preparation

On December 6, after authentication took longer than planned, store lookup and store management moved from Alp to Eliot. PR #8 implemented both workflows. The price form selects a branch through `GET /api/stores`, documented in the [shared technical contract](shared-technical-contract.md#12-stores-and-retailers).

- Run the evaluation checks, including invalid inputs and direct requests that bypass the browser.
- Finish the documentation listed above and back up the final database.
- Each person runs the full application on their own computer, since the demo uses the team's host. Rehearse the demo; each teammate should be able to explain any part of the system.

## Stretch goals (only after the core scope is complete)

- Product price history and trend charts
- Location-based filtering and advanced search
- Adding products directly to shopping lists from the catalog
- Multi-store basket optimization
- Additional automated testing and database query performance analysis
