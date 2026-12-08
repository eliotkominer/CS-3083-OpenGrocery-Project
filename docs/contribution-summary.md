# Contribution summary

Alp (GitHub `AlpartunG`) and Eliot (GitHub `eliotkominer`) share OpenGrocery's database, server, client, documentation, and review work. The [work plan](work-plan.md) records the dates and the [evaluation](evaluation.md) records test evidence.

Final summary for the December 8, 2026 submission.

## Alp

| Area                   | Work                                                                                                                                                                               | Evidence                                                                                      |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Project setup          | Repository with the Part 2 database and documentation; shared React, Express, and PostgreSQL foundation with database health checks                                                | Initial commits, PR #1                                                                        |
| UC01–UC03              | Product catalog, search, and single-product price comparison across stores, including products with no recorded price                                                              | PR #2                                                                                         |
| Shared contract        | Proposed the shared technical contract for sessions, passwords, demo accounts, schema changes, and error responses                                                                 | PR #5                                                                                         |
| UC05–UC06              | Customer registration, login, logout, PostgreSQL-backed sessions, bcrypt password hashing, CSRF protection, and role-specific home pages and navigation                            | PR #7                                                                                         |
| Database               | Migrations `05` (session table and email rule), `06` (demo passwords, through a provisioning script), and `07` (stricter email check and absolute session expiry)                  | PR #7                                                                                         |
| Testing                | Isolated test harness covering the schema, the authentication API, and 17 browser scenarios; authentication evaluation results                                                     | PR #7, [evaluation](evaluation.md)                                                            |
| Review                 | Reviewed and merged PRs #3, #4, and #6; requested four changes on PR #6 (local-only development login, consistent multi-query reads, NUL characters in text, and product variants) | PR #6 review                                                                                  |
| UC11–UC13              | Administrator price entry and inspection and product management                                                                                                                    | PR #9, [use-case report](use-case-report.md#uc11--administrator-adds-a-price-observation) |
| Integration            | Merged the store, price, and product work so price entry uses the shared store list and administrator Home shows save results                                                     | PR #9                                                                                         |
| UI/UX redesign         | Shared light and dark design, navigation, and responsive pages; branch-specific price history API and page (`/stores/:storeId/products/:productId`)                               | PR #10                                                                                        |
| Submission preparation | Setup instructions and file inventory lead.                                                                             | [README](../README.md), [inventory](file-inventory.md)                                        |

## Eliot

| Area               | Work                                                                                                                                                                                          | Evidence      |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| Checkpoint         | Read-only shopping list pages and API                                                                                                                                                         | PR #3         |
| Planning           | Updated the project documents with the agreed Part 3 scope and responsibilities                                                                                                               | PR #4         |
| Database           | Migration `04`: automatic IDs that continue after the seed, timestamp defaults, list items deleted with their list, and a role check                                                          | PR #6         |
| Shared server code | First session setup, the `requireLogin` and `requireRole` checks used by every protected route, input validation, and consistent multi-query reads                                            | PR #6         |
| UC07–UC10          | Private shopping lists: create, rename, delete; add, update, remove items; whole-list price comparison with complete and incomplete stores                                                    | PR #6         |
| UC15               | Administrator reports and statistics: totals, stores per retailer, products per category, current average prices, and monthly price observations for a date range, as bar charts and a table  | PR #6         |
| UC04, UC14         | Public store lookup with filters and each store's latest prices; administrator store management; migration `08` for one store per retailer and address; automated store API and browser tests | PR #8         |
| Documentation      | Use-case report sections and SQL for UC04, UC07–UC10, UC14, and UC15; evaluation plan and results; work plan; this summary                                                                    | PRs #6 and #8 |
| Review             | Reviewed and merged PRs #1, #2, #5, and #7; for PR #7, ran the full test suite and a fresh setup with real logins before merging                                                              | PR #7         |
| Final fixes        | Server-side product search (UC02) restored; customer Home shows the last failed list action; price times more than five minutes ahead are refused; small bug fixes                         | `fix/final-checks` |

## Shared

- Agreed the Part 3 scope on December 1 and the redistribution on December 6.
- Agreed schema changes before applying them: Eliot wrote migrations `04` and `08` (the latter at Alp's request in the PR #8 review), and Alp wrote `05`–`07`.
- Each person documents the SQL for their own features in the [use-case report](use-case-report.md).
- Integrated verification is recorded with observed results in the [evaluation](evaluation.md#final-verification--december-8-2026). The database backup and its restore check are described in the [README](../README.md#back-up-and-restore-the-final-database).
- Demo rehearsal on both computers is still to be done.
