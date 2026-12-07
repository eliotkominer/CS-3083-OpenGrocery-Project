# Grocery use cases and SQL

These are the team's Part 3 workflows, with the scope and owners agreed on December 1, 2026 and the store assignments updated on December 6. The Part 2 queries provide examples for design and testing. The [use-case report](use-case-report.md) records what each component executes. See the [implementation agreement](part3-implementation-plan.md) for the scope and shared decisions.

## Core use cases

| ID | Actor and action | Owner | Status | Implementation and Part 2 starting point |
| --- | --- | --- | --- | --- |
| UC01 | Public · browse products | Alp | Done | Q02 lists the catalog. Include variant when needed to distinguish packages. |
| UC02 | Public · search products | Alp | Done | Q02 supplies catalog fields. Parameterized search by name, brand, and category. |
| UC03 | Public · compare one product | Alp | Done | Q04 supplies current observations, Q05 compares bananas, Q06 identifies a cheapest branch, and Q12 finds never-priced products. Shows observation times and products with no recorded price. |
| UC04 | Public · look up stores | Eliot | Done | Q01 joins retailers and branches, Q13 counts branches, and Q18 filters to Albany, NY. Filters by text, retailer, city, and state; store IDs stay visible where a retailer has several branches. Each store page lists the latest price of every product observed there. |
| UC05 | Public · register a customer | Alp | Done | The registration form validates input, inserts a customer with a canonical unique email, starts a PostgreSQL-backed session, and opens the customer home. |
| UC06 | Account holder · log in and out | Alp | Done | One form signs in both roles. The frontend restores the current user on refresh and provides role-specific homes and navigation. The logout action destroys the active session. |
| UC07 | Customer · view own lists | Eliot | Done | Q07 joins lists to owners and Q17 summarizes contents. Reads are scoped to the signed-in owner. |
| UC08 | Customer · create, rename, delete a list | Eliot | Done | Owner-scoped writes. New IDs and creation times come from the database defaults; deleting a list removes its items by cascade. |
| UC09 | Customer · add, update, remove a list item | Eliot | Done | Q08 reads list 401. Owner-scoped writes using the list/product key, with positive decimal quantities. Adding a product already on the list is rejected; the customer changes its quantity instead. |
| UC10 | Customer · compare a selected list | Eliot | Done | Q09 returns only complete totals for 401. Binds the chosen owned list, shows the cheapest complete store (including ties), stores missing prices with the missing items, and an empty-list message. |
| UC11 | Administrator · add a price observation | Alp | Done | `/admin/prices` selects a branch from the public store list and adds an observation for an existing package and branch. The server supplies the submitter. Corrections add a new observation. |
| UC12 | Administrator · inspect price data | Alp | Done | `/admin/prices` groups attributed and unattributed observations, following Q10 and Q11, and lists products with no recorded price anywhere, following Q12. |
| UC13 | Administrator · add and edit products | Alp | Done | `/admin/products` creates packages and corrects their metadata in place. The page reloads the full product list after a save. |
| UC14 | Administrator · add and edit stores | Eliot | Done | `/admin/stores` adds and corrects branches for existing retailers. PostgreSQL rejects duplicate addresses within a retailer. The page reloads the full store list after a save. |
| UC15 | Administrator · view reports and statistics | Eliot | Done | Q13 counts stores per retailer, Q14 averages current prices across covered stores, and Q16 counts products per category. Shown as bar charts and a table, with monthly price-observation counts for a chosen date range. |

Every use case shows a clear success or error message. After a failed action, the home page displays the error.

For administrator writes in UC11–UC14, failed actions show the error on the form and on administrator Home when reached through in-app navigation. The [use-case report](use-case-report.md#uc11--administrator-adds-a-price-observation) documents inputs, access checks, SQL, and outcomes.

## Stretch goals

Only after the core use cases are complete.

| Feature | Starting point |
| --- | --- |
| Product price history and trend charts | Q15 lists bananas at store 101 chronologically. Accept the selected product and store. |
| Location-based filtering and advanced search | Store city, state, ZIP code, latitude, and longitude. |
| Add products to a shopping list from the catalog | Reuses the UC09 item insert. |
| Multi-store basket optimization | Extends UC10 to split a list across stores. |
| Additional automated testing and query performance analysis | Covers the use cases above. |

Customer ratings and comments from the airline handout have no grocery equivalent and are out of scope.

## Reading the query file

Q04, Q05, Q06, Q09, and Q14 all rank observations within a store/product pair. Q06 then ranks current store prices per product and returns one winner, breaking price ties by store ID. Q14 counts only stores with a current observation. Q10 and Q11 separate attributed and unattributed records. Q17 counts distinct list entries via their composite key and sums requested quantities, retaining empty lists through a left join.

Q05 (product 202), Q08/Q09 (list 401), Q15 (store 101/product 202), and Q18 (Albany, NY) hard-code sample inputs. Q07, Q08, Q09, and Q17 demonstrate database operations without enforcing request-level list ownership. Q01–Q18 are all reads. Registration, authentication, sessions, writes, and authorization are implemented in the application.

## Final report worksheet

For each implemented use case, record its actor, entry point, expected inputs, session/ownership checks, exact SQL with bound parameters, explanation of the rows read or written, and a reproducible success and failure case. Mark omitted or partial workflows accurately. Each teammate documents the SQL for the use cases they own in the [use-case report](use-case-report.md).
