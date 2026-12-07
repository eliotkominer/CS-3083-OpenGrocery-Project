# Part 3 work plan

The team has two members, Alp and Eliot. This plan records the split agreed on December 1, 2026, and the redistribution agreed on December 6. The [implementation agreement](part3-implementation-plan.md) has the full scope, API routes, and shared decisions. Both students contribute database, server, client, and documentation work, and each reviews the other's pull requests.

| When | Lead | Work | Actual |
| --- | --- | --- | --- |
| Before the progress checkpoint | Both | Shared React, Express, and PostgreSQL foundation. | PR #1 by Alp, merged November 24 by Eliot. |
| By November 24 | Alp, Eliot reviews | Product catalog, search, and price comparison by store. | PR #2, merged November 24. |
| By November 24 | Eliot, Alp reviews | Read-only view of seeded shopping lists and their items. | PR #3, merged November 24. |
| By December 1 | Both | Updated scope and responsibilities; session contents, password hashing, demo accounts, schema changes, and error conventions. | Docs PR #4 by Eliot, merged December 1. Contract PR #5 by Alp, merged December 3. |
| By December 3 | Eliot, Alp reviews | Shopping lists private to the signed-in customer, with the shared schema changes, login checks, and session setup they depend on. | Done December 2 in PR #6. |
| By December 5 | Eliot, Alp reviews | Create, rename, delete lists; add, update, remove items; whole-list price comparison; administrator reports and statistics. | Done December 2 in PR #6. Alp requested four changes on December 3; all were made and PR #6 merged the same day. |
| By December 3 | Alp, Eliot reviews | Registration, login, logout, sessions, role-specific home pages, working demo accounts for both roles. | Finished December 4 with CSRF protection and migrations `05`–`07`. PR #7 merged December 6 after Eliot's review and test run. |
| By December 5, moved December 6 | Eliot, Alp reviews | Public store lookup and administrator store creation and editing. | Completed in PR #8. Review added database-enforced address uniqueness, full list reloads, retained drafts, validation feedback, and automated store checks. |
| By December 5, then December 6–8 | Alp, Eliot reviews | Administrator price entry and inspection and product creation and editing. | Implemented in `4937d83`. Integration uses `GET /api/stores` for price entry. |
| By December 5 | Both | Error and success messages throughout the application and documentation of the schema changes. | The administrator outlet shares pending writes and result feedback for price, product, and store management, including Home feedback. Migration `08` on Alp's development database is pending approval. |
| December 6–8 | Alp | Database backup and restore, setup instructions, file inventory. | Setup and inventory reflect the integrated application. Final backup and independent restore are pending. |
| December 6–8 | Eliot | Evaluation, work plan, and contribution summary. | The [evaluation](evaluation.md) preserves earlier results and tracks integrated verification. The [contribution summary](contribution-summary.md) remains a draft for teammate review. |
| December 6–8 | Both | SQL documentation for each person's own features, integration testing, and demo rehearsal on both computers. | The use-case report includes the integrated store and administrator SQL. Integrated checks are tracked in the evaluation. Demo rehearsal remains pending. |
| After the core scope, if time allows | To be decided | Stretch goals: price history and trend charts, location filtering and advanced search, adding to lists from the catalog, multi-store basket optimization, automated tests and query performance analysis. | Not started. |

The [evaluation](evaluation.md) records the executed checks and the status of each planned case.

Record actual completion dates, pull requests, and review evidence as work finishes. The contribution summary for the final hand-in is based on these records.
