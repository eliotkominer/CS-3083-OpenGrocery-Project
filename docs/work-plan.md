# Part 3 work plan

The team has two members, Alp and Eliot. This plan records the split agreed on December 1, 2026. The [implementation agreement](part3-implementation-plan.md) has the full scope, API routes, and shared decisions. Both students contribute database, server, client, and documentation work, and each reviews the other's pull requests.

| When | Lead | Work and evidence |
| --- | --- | --- |
| Before the progress checkpoint | Both | Shared React, Express, and PostgreSQL foundation (PR #1). |
| By November 24 (done) | Alp, Eliot reviews | Product catalog, search, and price comparison by store (PR #2). |
| By November 24 (done) | Eliot, Alp reviews | Read-only view of seeded shopping lists and their items (PR #3). |
| By December 1 (done) | Both | Agree session contents, password hashing, demo accounts, schema changes, and error/message conventions (PR #5). |
| By December 3 | Alp, Eliot reviews | Registration, login, logout, sessions, role-specific home pages, working demo accounts for both roles. |
| By December 3 (done December 2) | Eliot, Alp reviews | Shopping lists private to the signed-in customer. |
| By December 5 | Alp, Eliot reviews | Administrator price entry, store lookup, administrator views, product and store management (add and edit). |
| By December 5 (done December 2) | Eliot, Alp reviews | Create, rename, delete lists; add, update, remove items; whole-list price comparison; administrator reports and statistics page. Also the shared schema changes, login checks, and session setup these depend on. |
| By December 5 | Both | Error and success messages throughout the application; agreed schema changes applied and documented. |
| December 6–8 | Alp | Database backup, setup instructions, file inventory. |
| December 6–8 | Eliot | Evaluation, work plan, and contribution summary. |
| December 6–8 | Both | SQL documentation for each person's own features; integration testing; demo rehearsal on each person's computer. |
| After the core scope, if time allows | To be decided | Stretch goals: price history and trend charts, location filtering and advanced search, adding to lists from the catalog, multi-store basket optimization, automated tests and query performance analysis. |

The December 4 checkout includes database migrations `05` and `06`, the complete authentication API, working demo accounts for both roles, and the browser authentication flows. The [evaluation](evaluation.md) records the executed checks.

Record actual completion dates, pull requests, and review evidence as work finishes. The contribution summary for the final hand-in is based on these records.
