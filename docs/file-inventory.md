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
| [backend/.env.example](../backend/.env.example) | PostgreSQL and session settings, trusted HTTPS proxy configuration, and the private demo file location |
| [backend/package.json](../backend/package.json), [package-lock.json](../backend/package-lock.json) | Backend commands and pinned dependency tree, including bcryptjs and connect-pg-simple |
| [backend/scripts/provisionDemoAccounts.js](../backend/scripts/provisionDemoAccounts.js) | Validates demo passwords and applies migration 06 as one transaction |
| [backend/src/server.js](../backend/src/server.js) | Express startup, route mounts, session store and cookie options, exact decimal JSON parsing for administrator writes, and API error responses |
| [backend/src/routes/auth.js](../backend/src/routes/auth.js) | Registration, password login, current-user retrieval, logout, and token bootstrap |
| [backend/src/routes/adminPrices.js](../backend/src/routes/adminPrices.js) | Administrator price observation insertion, branch choices, and Q10–Q12 inspection |
| [backend/src/routes/adminProducts.js](../backend/src/routes/adminProducts.js) | Administrator product creation, validation, and partial metadata updates |
| [backend/src/db/snapshot.js](../backend/src/db/snapshot.js) | Shared read-only transactions for list detail, list comparison, and price inspection |
| [backend/src/middleware/auth.js](../backend/src/middleware/auth.js) | Session creation and server-side checks for authenticated users and roles |
| [backend/src/middleware/csrf.js](../backend/src/middleware/csrf.js) | Session token generation, legacy restoration, and centralized mutation checks |
| [backend/src/passwords.js](../backend/src/passwords.js) | Shared bcrypt cost, byte limit, and new-password validation |
| [backend/src/validation.js](../backend/src/validation.js) | Shared ID, date, decimal, text, and email input parsers |
| [backend/test/auth.test.js](../backend/test/auth.test.js), [csrf-fixture.js](../backend/test/csrf-fixture.js) | Database-backed authentication and CSRF regressions using provisioned demo accounts |
| [backend/test/auth-faults.test.js](../backend/test/auth-faults.test.js) | TLS, timing, session write and delete failure checks, and the registration race regression |
| [backend/test/auth-schema.test.js](../backend/test/auth-schema.test.js), [run-isolated-auth.sh](../backend/test/run-isolated-auth.sh) | Disposable database setup, migration and SQL verification, and authentication and administrator suite entry point |
| [backend/test/admin-management.test.js](../backend/test/admin-management.test.js) | Administrator API and PostgreSQL checks for permissions, prices, attribution, products, and preserved references |
| [frontend/src/main.jsx](../frontend/src/main.jsx), [App.jsx](../frontend/src/App.jsx), [App.css](../frontend/src/App.css) | Root providers, role-aware navigation, and shared account-page styles |
| [frontend/src/AppRoutes.jsx](../frontend/src/AppRoutes.jsx) | Public and role-specific routes, including authentication and administrator home feedback |
| [frontend/src/api/client.js](../frontend/src/api/client.js), [useApiData.js](../frontend/src/api/useApiData.js) | Same-origin requests, in-memory CSRF tokens, and abortable page data loading |
| [frontend/src/features/auth/AuthProvider.jsx](../frontend/src/features/auth/AuthProvider.jsx), [useAuth.js](../frontend/src/features/auth/useAuth.js) | In-memory authentication state, session restoration, serialized mutations, and protected requests |
| [frontend/src/features/auth/AuthPage.jsx](../frontend/src/features/auth/AuthPage.jsx) | Registration and login forms and their validation feedback |
| [frontend/src/features/auth/RequireRole.jsx](../frontend/src/features/auth/RequireRole.jsx), [SessionStatus.jsx](../frontend/src/features/auth/SessionStatus.jsx) | Protected route gates and recoverable session feedback |
| [frontend/src/features/auth/AccountHome.jsx](../frontend/src/features/auth/AccountHome.jsx), [authRules.js](../frontend/src/features/auth/authRules.js) | Role-specific homes, continuation allowlist, and password byte and character rules |
| [frontend/src/features/lists/ShoppingLists.jsx](../frontend/src/features/lists/ShoppingLists.jsx), [ShoppingListDetail.jsx](../frontend/src/features/lists/ShoppingListDetail.jsx) | List and item workflows with account-scoped requests and notices |
| [frontend/src/features/admin/AdminPrices.jsx](../frontend/src/features/admin/AdminPrices.jsx) | Price form, submission feedback, and attributed, unattributed, and unpriced tables |
| [frontend/src/features/admin/AdminProducts.jsx](../frontend/src/features/admin/AdminProducts.jsx) | Product creation and editing, full catalog reload, and result feedback |
| [frontend/src/features/admin/ProductTable.jsx](../frontend/src/features/admin/ProductTable.jsx), [AdminManagement.css](../frontend/src/features/admin/AdminManagement.css) | Shared administrator product table and responsive form and table styles |
| [frontend/src/features/admin/useAdminActionNotice.js](../frontend/src/features/admin/useAdminActionNotice.js) | Account-scoped administrator save status, result notices, and list refresh triggers |
| [frontend/test/auth-rules.test.js](../frontend/test/auth-rules.test.js) | Redirect allowlist and registration password boundary checks |
| [frontend/test/auth-browser.mjs](../frontend/test/auth-browser.mjs) | Chromium integration scenarios using the disposable database and private demo file |
| [frontend/test/admin-management-browser.mjs](../frontend/test/admin-management-browser.mjs) | Chromium administrator workflows, mobile and keyboard checks, and optional screenshots |
| [project-context.md](project-context.md) | Historical design, SQL baseline, course requirements, and open decisions |
| [use-cases.md](use-cases.md) | Agreed grocery use cases with owners, status, and Part 2 query cross-reference |
| [work-plan.md](work-plan.md) | Agreed split, owners, reviewers, and dates through December 8 |
| [progress-report.md](progress-report.md) | Internal worksheet for gathering evidence before the mandatory report |
| [use-case-report.md](use-case-report.md) | Each implemented use case with its checks and the exact SQL it executes |
| [evaluation.md](evaluation.md) | Expected behavior and checks for the team to run |
| [part3-implementation-plan.md](part3-implementation-plan.md) | Agreed Part 3 scope, ownership, API routes, shared decisions, milestones, and stretch goals |
| [shared-technical-contract.md](shared-technical-contract.md) | Session and authentication behavior, migration order, and administrator API contracts |
| [file-inventory.md](file-inventory.md) | This index and the reference-file locations |

Scripts `01`–`03` are the submitted SQL. For final hand-in, inventory each actual frontend, backend, SQL, backup, and support file with its function and remove planning-only entries as appropriate.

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
