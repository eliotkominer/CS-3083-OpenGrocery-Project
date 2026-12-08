# File inventory

## Repository files

| File | Purpose |
| --- | --- |
| [.gitignore](../.gitignore) | Excludes generated files, local credentials, backups, and course PDFs |
| [README.md](../README.md) | Public project overview and navigation |
| [database/01_create_tables.sql](../database/01_create_tables.sql) | Submitted schema with seven table definitions and constraints |
| [database/02_insert_data.sql](../database/02_insert_data.sql) | Submitted fictional rows with explicit IDs and dated price observations |
| [database/03_queries_and_results.sql](../database/03_queries_and_results.sql) | Submitted Q01–Q18 with descriptive comments |
| [database/04_part3_schema_changes.sql](../database/04_part3_schema_changes.sql) | Part 3 schema changes: automatic IDs, timestamp defaults, list-item cascade, role check |
| [database/05_authentication_schema.sql](../database/05_authentication_schema.sql) | Requires canonical email values and creates the PostgreSQL session table and expiry index |
| [database/06_demo_accounts.sql](../database/06_demo_accounts.sql) | Updates placeholder hashes for the three seeded demo accounts with bound values |
| [database/07_authentication_hardening.sql](../database/07_authentication_hardening.sql) | Enforces the API's canonical email format and converts trusted session deadlines into absolute timestamps |
| [database/08_store_address_uniqueness.sql](../database/08_store_address_uniqueness.sql) | Reports conflicting store IDs before adding a normalized address index scoped to each retailer |
| [backend/.env.example](../backend/.env.example) | PostgreSQL and session settings, trusted HTTPS proxy configuration, and the private demo file location |
| [backend/package.json](../backend/package.json), [package-lock.json](../backend/package-lock.json) | Backend commands and pinned dependency tree, including bcryptjs and connect-pg-simple |
| [backend/scripts/provisionDemoAccounts.js](../backend/scripts/provisionDemoAccounts.js) | Validates demo passwords and applies migration 06 as one transaction |
| [backend/src/server.js](../backend/src/server.js) | Express startup, route mounts, session and CSRF setup, exact numeric JSON parsing for administrator writes, and API error responses |
| [backend/src/routes/auth.js](../backend/src/routes/auth.js) | Registration, password login, current-user retrieval, logout, and token bootstrap |
| [backend/src/routes/products.js](../backend/src/routes/products.js), [stores.js](../backend/src/routes/stores.js), [retailers.js](../backend/src/routes/retailers.js) | Public catalog, current prices, branch price history, store lookup, and retailer endpoints |
| [backend/src/routes/lists.js](../backend/src/routes/lists.js), [listItems.js](../backend/src/routes/listItems.js) | Owner-scoped list and item operations, including whole-basket comparison |
| [backend/src/routes/adminPrices.js](../backend/src/routes/adminPrices.js) | Administrator price observation insertion and Q10–Q12 inspection |
| [backend/src/routes/adminProducts.js](../backend/src/routes/adminProducts.js) | Administrator product creation, validation, and partial metadata updates |
| [backend/src/routes/adminStores.js](../backend/src/routes/adminStores.js) | Administrator store creation and editing, with address-index and retailer-reference error mapping |
| [backend/src/routes/adminReports.js](../backend/src/routes/adminReports.js) | Administrator statistics for stores, products, current prices, and observations |
| [backend/src/stores/storeInput.js](../backend/src/stores/storeInput.js), [storeQueries.js](../backend/src/stores/storeQueries.js) | Shared store validation and SQL for reads and mutations |
| [backend/src/db/pool.js](../backend/src/db/pool.js) | PostgreSQL pool used by Express and the session store |
| [backend/src/db/snapshot.js](../backend/src/db/snapshot.js) | Shared read-only transactions for list detail, list comparison, and price inspection |
| [backend/src/middleware/auth.js](../backend/src/middleware/auth.js) | Session creation and server-side checks for authenticated users and roles |
| [backend/src/middleware/csrf.js](../backend/src/middleware/csrf.js) | Session token generation, legacy restoration, and centralized mutation checks |
| [backend/src/passwords.js](../backend/src/passwords.js) | Shared bcrypt cost, byte limit, and new-password validation |
| [backend/src/validation.js](../backend/src/validation.js) | Shared ID, date, decimal, text, email, coordinate, state, and ZIP input parsers |
| [backend/test/auth.test.js](../backend/test/auth.test.js), [csrf-fixture.js](../backend/test/csrf-fixture.js) | Database-backed authentication and CSRF regressions using provisioned demo accounts |
| [backend/test/auth-faults.test.js](../backend/test/auth-faults.test.js) | TLS, timing, session write and delete failure checks, and the registration race regression |
| [backend/test/auth-schema.test.js](../backend/test/auth-schema.test.js), [store-schema.test.js](../backend/test/store-schema.test.js) | Authentication and store migrations, including duplicate detection and existing-row preservation |
| [backend/test/isolation.js](../backend/test/isolation.js), [server-readiness.js](../backend/test/server-readiness.js), [isolation.test.js](../backend/test/isolation.test.js) | Disposable PostgreSQL identity, TCP availability, and spawned-server readiness checks and regressions |
| [backend/test/backend-fixture.js](../backend/test/backend-fixture.js), [run-isolated-auth.sh](../backend/test/run-isolated-auth.sh) | Backend test process and sign-in helpers, disposable setup, historical SQL, and suite orchestration |
| [backend/test/admin-management.test.js](../backend/test/admin-management.test.js) | Administrator API and PostgreSQL checks for permissions, prices, attribution, products, and preserved references |
| [backend/test/stores.test.js](../backend/test/stores.test.js) | Store API checks for public lookup, role and CSRF enforcement, validation, and concurrent duplicate writes |
| [backend/test/store-price-history.test.js](../backend/test/store-price-history.test.js) | Public history checks for branch isolation, chronology, tie order, boundaries, and empty results |
| [frontend/package.json](../frontend/package.json), [package-lock.json](../frontend/package-lock.json), [vite.config.js](../frontend/vite.config.js), [eslint.config.js](../frontend/eslint.config.js) | Frontend commands, pinned dependencies, same-origin API proxy, and lint rules |
| [frontend/index.html](../frontend/index.html), [src/index.css](../frontend/src/index.css), [favicon.svg](../frontend/public/favicon.svg) | Browser entry document, base styles, and site icon |
| [frontend/.gitignore](../frontend/.gitignore), [README.md](../frontend/README.md) | Vite scaffold ignore rules and starter documentation |
| [frontend/src/assets/hero.png](../frontend/src/assets/hero.png), [react.svg](../frontend/src/assets/react.svg), [vite.svg](../frontend/src/assets/vite.svg), [icons.svg](../frontend/public/icons.svg) | Retained scaffold assets |
| [frontend/src/main.jsx](../frontend/src/main.jsx), [App.jsx](../frontend/src/App.jsx), [App.css](../frontend/src/App.css) | Root providers, role-aware navigation, and shared account-page styles |
| [frontend/src/AppRoutes.jsx](../frontend/src/AppRoutes.jsx) | Public and role-specific routes, including authentication and administrator home feedback |
| [frontend/src/api/client.js](../frontend/src/api/client.js), [useApiData.js](../frontend/src/api/useApiData.js) | Same-origin requests, in-memory CSRF tokens, ordered page loads, and independent refresh errors |
| [frontend/src/components/LoadError.jsx](../frontend/src/components/LoadError.jsx), [Notice.jsx](../frontend/src/components/Notice.jsx), [Notice.css](../frontend/src/components/Notice.css) | Shared request errors, status notices, and notice styles |
| [frontend/src/features/auth/AuthProvider.jsx](../frontend/src/features/auth/AuthProvider.jsx), [useAuth.js](../frontend/src/features/auth/useAuth.js) | In-memory authentication state, session restoration, serialized mutations, and protected requests |
| [frontend/src/features/auth/AuthPage.jsx](../frontend/src/features/auth/AuthPage.jsx) | Registration and login forms and their validation feedback |
| [frontend/src/features/auth/RequireRole.jsx](../frontend/src/features/auth/RequireRole.jsx), [SessionStatus.jsx](../frontend/src/features/auth/SessionStatus.jsx) | Protected route gates and recoverable session feedback |
| [frontend/src/features/auth/AccountHome.jsx](../frontend/src/features/auth/AccountHome.jsx), [authRules.js](../frontend/src/features/auth/authRules.js) | Customer home, continuation allowlist, and password byte and character rules |
| [frontend/src/features/lists/ShoppingLists.jsx](../frontend/src/features/lists/ShoppingLists.jsx), [ShoppingListDetail.jsx](../frontend/src/features/lists/ShoppingListDetail.jsx) | List and item workflows with account-scoped requests and notices |
| [frontend/src/features/lists/ListComparison.jsx](../frontend/src/features/lists/ListComparison.jsx), [ShoppingLists.css](../frontend/src/features/lists/ShoppingLists.css), [accessMessages.js](../frontend/src/features/lists/accessMessages.js), [formatQuantity.js](../frontend/src/features/lists/formatQuantity.js) | List comparison, list feature styling, role errors, and quantity formatting |
| [frontend/src/features/products/ProductCatalog.jsx](../frontend/src/features/products/ProductCatalog.jsx), [ProductCatalog.css](../frontend/src/features/products/ProductCatalog.css), [ProductPriceComparison.jsx](../frontend/src/features/products/ProductPriceComparison.jsx), [ProductPriceComparison.css](../frontend/src/features/products/ProductPriceComparison.css) | Catalog search, latest prices by store, and product page styles |
| [frontend/src/features/admin/AdminHome.jsx](../frontend/src/features/admin/AdminHome.jsx) | Administrator quick actions and inventory and observation totals |
| [frontend/src/features/admin/AdminPrices.jsx](../frontend/src/features/admin/AdminPrices.jsx) | Price form and public branch selector, submission feedback, and attributed, unattributed, and unpriced tables |
| [frontend/src/features/admin/AdminProducts.jsx](../frontend/src/features/admin/AdminProducts.jsx) | Product creation and editing, full catalog reload, and result feedback |
| [frontend/src/features/admin/ManageStores.jsx](../frontend/src/features/admin/ManageStores.jsx), [StoreEditorTable.jsx](../frontend/src/features/admin/StoreEditorTable.jsx) | Store creation and inline editing with shared administrator save state and independent store-list refresh feedback |
| [frontend/src/features/admin/AdminReports.jsx](../frontend/src/features/admin/AdminReports.jsx), [AdminReports.css](../frontend/src/features/admin/AdminReports.css), [BarChart.jsx](../frontend/src/features/admin/BarChart.jsx) | Administrator reports, responsive charts, and report page styling |
| [frontend/src/features/admin/ProductTable.jsx](../frontend/src/features/admin/ProductTable.jsx), [AdminManagement.css](../frontend/src/features/admin/AdminManagement.css) | Shared administrator product table and responsive form and table styles |
| [frontend/src/features/admin/useAdminActionNotice.js](../frontend/src/features/admin/useAdminActionNotice.js) | Account-scoped administrator save status, result notices, and list refresh triggers |
| [frontend/src/features/stores/StoreLookup.jsx](../frontend/src/features/stores/StoreLookup.jsx), [StoreDetail.jsx](../frontend/src/features/stores/StoreDetail.jsx), [StoreFilters.jsx](../frontend/src/features/stores/StoreFilters.jsx), [filterParams.js](../frontend/src/features/stores/filterParams.js) | Public lookup, branch price detail, filter controls, and URL query handling |
| [frontend/src/features/stores/StorePriceHistory.jsx](../frontend/src/features/stores/StorePriceHistory.jsx), [StorePriceHistory.css](../frontend/src/features/stores/StorePriceHistory.css) | Branch-specific package details, price plot, and exact observation table |
| [frontend/src/features/stores/StoreForm.jsx](../frontend/src/features/stores/StoreForm.jsx), [storeText.js](../frontend/src/features/stores/storeText.js), [Stores.css](../frontend/src/features/stores/Stores.css) | Store add and edit form, display helpers, and shared store page styles |
| [frontend/test/auth-rules.test.js](../frontend/test/auth-rules.test.js) | Redirect allowlist and registration password boundary checks |
| [frontend/test/auth-browser.mjs](../frontend/test/auth-browser.mjs) | Chromium integration scenarios using the disposable database and private demo file |
| [frontend/test/admin-management-browser.mjs](../frontend/test/admin-management-browser.mjs) | Chromium administrator workflows, mobile and keyboard checks, and optional screenshots |
| [frontend/test/stores-browser.mjs](../frontend/test/stores-browser.mjs) | Chromium store lookup and management, store-list refresh ordering, and optional screenshots |
| [project-context.md](project-context.md) | Historical design, SQL baseline, course requirements, and open decisions |
| [use-cases.md](use-cases.md) | Agreed grocery use cases with owners, status, and Part 2 query cross-reference |
| [work-plan.md](work-plan.md) | Agreed split, owners, reviewers, and dates through December 8 |
| [contribution-summary.md](contribution-summary.md) | Final workstream ownership and contribution evidence |
| [progress-report.md](progress-report.md) | Historical worksheet used to gather evidence for the mandatory progress report |
| [use-case-report.md](use-case-report.md) | Each implemented use case with its checks and the exact SQL it executes |
| [evaluation.md](evaluation.md) | Acceptance checks, executed results, and final verification |
| [redesign-plan.md](redesign-plan.md) | Approved redesign phases, scope, and acceptance criteria (shipped in PR #10) |
| [design-system.md](design-system.md) | Approved theme, typography, controls and responsive layouts |
| [part3-implementation-plan.md](part3-implementation-plan.md) | Agreed Part 3 scope, ownership, API routes, shared decisions, milestones, and stretch goals |
| [shared-technical-contract.md](shared-technical-contract.md) | Session and authentication behavior, migration order, and administrator API contracts |
| [file-inventory.md](file-inventory.md) | This index and the reference-file locations |
| [evidence/lists-index.png](evidence/lists-index.png), [list-401-detail.png](evidence/list-401-detail.png), [list-invalid-id.png](evidence/list-invalid-id.png), [list-not-found.png](evidence/list-not-found.png) | Historical shopping-list evidence |

Scripts `01`–`03` are the submitted SQL. The final private database backup and its independent restore check are described in the [README](../README.md#back-up-and-restore-the-final-database).

## External course references

Paths below are relative to the team's Fall 2026 `databases/` course folder. The team keeps these PDFs there.

| File | What it establishes |
| --- | --- |
| `Syllabus of Intro to Databases (CS-UY 3083 Sec A) Fall 2026 V3.pdf` | Track A technologies, authorship rules, tentative schedule |
| `proj/Part 1_Part 2_Part 3 of Course Project Fall 2026 V2.pdf` | Assignment instructions, deadlines, required evidence, final demo |
| `proj/database project part 1.pdf` | Two-page Part 1 document with ER diagram (p. 1) and design narrative (p. 2) |
| `proj/database project part 1 er diagram.pdf` | Standalone drawing with the same six entities and six relationships |
| `proj/database project part 2/database project relational_schema.pdf` | Hand-drawn relational schema with key arrows and the table `ShoppingListItem` |

The submitted copies of the three SQL files came from `proj/database project part 2/`. The team's onboarding briefing supplies the topic approval, proposed stack, use cases, and Eastern time convention. Check course records for instructor feedback, scope and DBMS approvals, and later announcements.
