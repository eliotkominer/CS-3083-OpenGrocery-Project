# OpenGrocery Part 3 — implementation agreement

**Team:** Alp and Eliot. **Status:** scope and split agreed on December 1, 2026. The shared authentication and database decisions below still need to be confirmed before parallel work starts.  
**Checkpoint:** November 24, 2026, 11:59 pm ET (submitted). **Final:** December 8, 2026, 11:59 pm ET, unless the instructor announces changes.

## Shared structure

```text
project-opengrocery/
  frontend/             React + Vite, JavaScript
    src/components/     shared reusable components
    src/features/products/   Alp: catalog and prices
    src/features/lists/      Eliot: shopping lists and list comparison
    src/features/auth/       Alp: registration, login, logout, home pages
    src/features/admin/      Alp: price entry, product/store management; Eliot: reports
    src/api/            requests to Express
  backend/              Node.js + Express
    src/routes/         HTTP routes by feature
    src/db/             PostgreSQL connection and query modules
    src/middleware/     session and authorization checks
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

Everything in this section is required for the final submission. Product browsing, search, and single-product comparison are already done.

**Alp**

- Customer registration, login, logout, and sessions
- Customer and administrator home pages and navigation
- Administrator price entry
- Store lookup and the required administrator views of price data
- Administrator product and store management: adding and editing records

**Eliot**

- Making shopping lists private to each customer
- Creating, renaming, and deleting lists
- Adding, removing, and updating list items
- Comparing the total price of a shopping list across stores
- Administrator reports and statistics page (table or bar chart)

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

Routes marked "done" exist on `main`. The others are proposed. Agree JSON shapes and error responses before coding. The browser never connects directly to PostgreSQL; database credentials stay with the backend.

| Method and route | Purpose | Owner | Status |
| --- | --- | --- | --- |
| GET /api/products | Browse and search catalog | Alp | Done |
| GET /api/products/:productId/prices | Current observed prices by store | Alp | Done |
| GET /api/stores | Store lookup | Alp | Planned |
| POST /api/auth/register, /login, /logout; GET /api/auth/me | Customer registration and sessions | Alp | Planned |
| POST /api/admin/prices | Add a dated price observation | Alp | Planned |
| POST, PATCH /api/admin/products, /api/admin/stores | Add and edit products and stores | Alp | Planned |
| GET /api/admin/reports | Statistics for the reports page | Eliot | Planned |
| GET /api/lists | The signed-in customer's lists (currently all seeded lists, read-only) | Eliot | Read-only version done |
| GET /api/lists/:listId | Items and quantities of an owned list | Eliot | Read-only version done |
| POST /api/lists; PATCH, DELETE /api/lists/:listId | Create, rename, delete an owned list | Eliot | Planned |
| POST, PATCH, DELETE /api/lists/:listId/items | Add, update, remove list items | Eliot | Planned |
| GET /api/lists/:listId/compare | Complete list cost across stores, with coverage | Eliot | Planned |

## Shared decisions to confirm now

Agree on these before December 3, so list work and administrator work can proceed against a stand-in session while authentication is built.

1. **Session contents.** What the session stores (proposed: `userId` and `role`) and the middleware names for "must be logged in" and "must be an administrator." Every protected route checks the session on the server and confirms the role from the database.
2. **Password hashing.** bcrypt is proposed. The handout illustrates MD5, so the final report states which was used and why.
3. **Demo accounts.** Working credentials for at least one customer and one administrator, created by a script rather than the `DEMO_HASH_*` placeholders.
4. **Schema changes.** Which small changes to make, such as automatic ID generation, a `created_at` default, and deleting a list's items with the list. Also decide whether to edit the Part 2 scripts or add a separate Part 3 SQL file, and keep the seed data loading cleanly either way.
5. **Errors and messages.** A shared JSON error shape (currently `{ "error": "..." }`) and how success and failure messages are shown in the browser.

## Database rules

Preserve the seven submitted tables: `retailer`, `store`, `product`, `"User"`, `shoppinglist`, `shoppinglistitem`, `pricerecord`. `Contains` is the ER relationship, not a SQL table. Small, necessary schema improvements are allowed, as the handout permits, when both teammates agree and the change is documented with its reason; the seed data must still load. Use `observed_at DESC, price_record_id DESC` to break ties in latest price observations. Compare identical packaged products at specific branches. Missing price is unknown, not zero. Count only stores with complete coverage when calculating list totals. Price records are append-only. Use parameterized SQL and enforce ownership/roles on the server.

## Milestones

### By December 3 — authentication and ownership foundation

- Alp: registration, login, logout, sessions, role-specific home pages, and working demo accounts.
- Eliot: lists scoped to the signed-in customer, built against the agreed session contents.
- Both: agreed schema changes applied and documented.

### By December 5 — all core features

- Alp: price entry, store lookup, administrator views, product and store management.
- Eliot: list and item create/update/delete, list price comparison, reports and statistics page.
- Both: error and success messages throughout; cross-review and merge each pull request.

### December 6–8 — testing, documentation, and demo preparation

- Run the evaluation checks, including invalid inputs and direct requests that bypass the browser.
- Finish the documentation listed above and back up the final database.
- Each person runs the full application on their own computer, since the demo uses the team's host. Rehearse the demo; each teammate should be able to explain any part of the system.

## Stretch goals (only after the core scope is complete)

- Product price history and trend charts
- Location-based filtering and advanced search
- Adding products directly to shopping lists from the catalog
- Multi-store basket optimization
- Additional automated testing and database query performance analysis
