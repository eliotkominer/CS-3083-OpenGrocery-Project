# OpenGrocery

OpenGrocery is a two-person grocery price comparison project for NYU Tandon's **CS-UY 3083, Introduction to Databases, Fall 2026**. A shopper should be able to answer two questions: “Which branch has the lowest recorded price for this product?” and “Where can I buy everything on my list for the lowest total?”

## Project status

The team submitted the ER design in Part 1 and the relational design, PostgreSQL scripts, and sample queries in Part 2. Part 3, the web application, is in progress and due December 8, 2026. The prices and stores in the seed are fictional.

Working now: product browsing and search, comparing one product's latest price across stores, and a read-only view of the seeded shopping lists. The team agreed the remaining core scope on December 1, 2026: customer registration and login, private shopping lists with full editing, whole-list price comparison, store lookup, and administrator price entry, product and store management, and reports. See the [implementation agreement](docs/part3-implementation-plan.md).

## Database and application

The Part 2 design has seven tables. `Retailer` and `Store` distinguish a chain from a branch. `Product` describes a particular package. `PriceRecord` keeps dated observations for a product at a branch. `"User"`, `ShoppingList`, and `ShoppingListItem` connect owners to lists and products to requested quantities. Part 3 may add small, agreed schema improvements to these tables.

The stack is React with JavaScript, HTML, and CSS in the browser, an Express API on Node.js, and PostgreSQL. Anyone can search products, compare prices, and look up stores. Customers register, log in, manage their own lists, and compare a list's total cost at branches with prices for every item. Administrators are provisioned rather than self-registered; they add dated price observations without overwriting history, add and edit products and stores, and view reports.

## Where to start

| Location                                                                      | Contents                                                               |
| ----------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| [database/](database/)                                                        | Submitted PostgreSQL schema, demonstration data, and Q01–Q18           |
| [Project context](docs/project-context.md)                                    | ER design, SQL constraints, sample data, and course requirements       |
| [Use cases](docs/use-cases.md)                                                | Agreed features and their connections to the Part 2 queries          |
| [Work plan](docs/work-plan.md) and [progress report](docs/progress-report.md) | Agreed split and dates, and the November checkpoint evidence sheet     |
| [Evaluation](docs/evaluation.md) and [file inventory](docs/file-inventory.md) | Checks to run before the demo and an index of project files            |

For a fresh PostgreSQL database, start with [the table definitions](database/01_create_tables.sql), load [the demonstration data](database/02_insert_data.sql), and apply [the Part 3 schema changes](database/04_part3_schema_changes.sql). [The example queries](database/03_queries_and_results.sql) can be run at any point after the data is loaded. The backend also needs `SESSION_SECRET` in `backend/.env`; see `backend/.env.example`.

The team keeps course PDFs in its external course folder.
