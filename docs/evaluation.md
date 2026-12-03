# Part 3 evaluation plan

These checks cover the core scope agreed on December 1, 2026. Eliot owns this evaluation. **All checks below are pending until run and recorded.** The list-401 totals and missing coverage examples are expectations derived from the seed. Preserve the original files and use a separate test database when the team begins verification.

| Case | Expected behavior to check |
| --- | --- |
| Restore the baseline | A fresh PostgreSQL database loads all seven tables and the seed. Confirm counts from the project context, run Q01–Q18, and save results with the environment and date. Independently restore the eventual final backup. |
| Historical price | For bananas at store 101, current comparison uses $0.55. History retains $0.59. With two observations at the same time, Q04 selects the larger record ID. |
| Branch and package identity | Walmart's two branches remain separate. Same-name products with different package details remain distinguishable by product ID. |
| Missing observation | Papaya is discoverable with a clear unknown-price state. A recorded zero price, permitted by the DDL, is distinct from an absent observation. |
| Full-list comparison | For list 401, ALDI 103 is cheapest at $11.25. Stores 101, 102, and 104 total $12.67, $13.25, and $14.55 respectively. Quantities affect the total. |
| Incomplete and empty lists | For list 402, show the missing milk price at stores 102 and 103 and exclude both from cheapest-complete selection. An empty list gets its own message. |
| Registration and sessions | Test the demo accounts for both roles, duplicate email, bad password, and logout. Protected requests require a valid session after login and fail after logout. Each role lands on its own home page. |
| No administrator self-registration | Public registration only creates customers. A request that tries to register with the administrator role is rejected by the backend. |
| List ownership | Two customers can manage their own lists. Reading, editing, deleting, or comparing another owner's list is denied by the backend. Verify populated-list deletion and that failed changes preserve consistent data. |
| List quantities | Check positive decimal quantities, zero, negative input, and repeated products. Confirm one entry per list/product pair. |
| Authorized price entry | A customer cannot submit via a direct request. An admin can append a dated record. Reject invalid references and negative prices. Earlier observations are never changed or deleted, and history remains readable. |
| Product and store management | An admin can add and edit products and stores, and sees the full list after each change. A customer or signed-out request is denied by the backend. Reject missing required fields and references to a retailer that does not exist. |
| Reports and statistics | The admin reports page shows stores per retailer, average current prices across covered stores, and products per category, matching Q13, Q14, and Q16 on the seed. Customers cannot open it. |
| Schema changes | After the agreed schema changes, a fresh database still loads the seed. New lists, products, stores, and price records receive IDs without conflicts. |
| Messages | Each action shows a success or error message. After a failed action, the home page displays the error. |
| Input and display | Search and list names containing quotes or markup are handled as data. Verify bound SQL values, safe text rendering, and usable errors. |

For each executed check, record the date, tester, database state, steps, expected result, actual result, and evidence. Re-run failed cases after fixes and retain both observations. Use cases without a demonstrated result remain pending.

## Results: shopping lists, list comparison, and reports

**Date:** December 2, 2026. **Tester:** Eliot. **Database:** fresh PostgreSQL 18 database loaded with `01_create_tables.sql`, `02_insert_data.sql`, and `04_part3_schema_changes.sql`. **Sessions:** started with the development-only login route (`ENABLE_DEV_LOGIN=true`) as Alex (301, customer), Jordan (302, customer), and Morgan (304, administrator), because the real login routes are not merged yet. **Method:** HTTP requests with `curl` for every route, including invalid input and requests that bypass the browser, then a scripted Chromium run through the pages.

| Check | Expected | Actual |
| --- | --- | --- |
| Schema changes | Seed still loads; new rows get the next free ID and the current time; deleting a list deletes its items; an unknown role is rejected | As expected. New list, price record, and product got IDs after the seed's highest; deleting list 401 in a rolled-back transaction left 0 items; role `boss` violated `user_role_check` |
| Signed out | Lists and reports refuse access | `401` from the API; both pages ask the user to log in |
| Wrong role | Administrator cannot use lists; customer cannot open reports | `403` from the API; both pages explain who the feature is for |
| List ownership | Alex sees only list 401; reading, renaming, deleting, adding to, updating, removing from, or comparing another customer's list is refused | Alex's `/lists` shows only "Weekly Groceries". Every cross-customer request returned `404` and changed nothing; Jordan's browser shows "Shopping list not found." for Alex's list |
| Create and rename | Trimmed name saved; blank, missing, 101-character names and malformed JSON rejected | `201`/`200` with success messages; `400` with a message for each invalid case. A name containing `<b>` is stored and shown as plain text |
| List quantities | Positive decimals with two places accepted; 0, −1, 1.234 rejected; one entry per product | 1.5 stored as 1.50; invalid quantities `400` (the browser also blocks 0); adding a product twice `409` |
| Item update and removal | Quantity changes; removing twice fails the second time | `200` then the new quantity shows; remove `204` then `404` |
| Populated-list deletion | List and its items removed after confirmation | `204`; page returns to the lists with "Deleted …"; the list then returns `404` |
| Full-list comparison | For list 401, ALDI 103 is cheapest at $11.25; stores 101, 102, 104 total $12.67, $13.25, $14.55 | Exactly these totals, in this order; page reads "Cheapest complete basket: ALDI at $11.25." |
| Incomplete and empty lists | For list 402, stores 102 and 103 shown as missing Whole Milk and given no total; an empty list gets its own message | As expected: Walmart 101 $8.03 and 104 $8.77 complete; Target 102 and ALDI 103 listed with "Whole Milk" missing. Empty list shows no stores and an "add products" message |
| Quantities affect totals | 3 × Whole Milk ($3.49) + 1.5 × Bananas ($0.55) at Walmart 101 = $11.295 → $11.30 | $11.30 |
| Reports and statistics | Stores per retailer, products per category, and average current prices match Q13, Q16, Q14 | Walmart 2, ALDI 1, Target 1; Produce 4, Dairy 3, Pantry 2, Bakery 1, Beverages 1, Meat 1; averages match Q14, and Papaya shows "No recorded price" |
| Report date range | Range filters monthly observations; invalid dates and reversed ranges rejected | All dates: November 2026, 37. From 2026-12-01: empty with a message. 2026-02-30 and from-after-to: `400` |
| Invalid IDs and unknown routes | Clear `400`/`404` JSON errors | `/api/lists/abc` and `/0` → `400`; unknown `/api/…` → `404` |
| Browser console | No unexpected errors | None, apart from the deliberate `400`/`403`/`404` responses |

### Re-test after review (December 3, 2026)

Same setup, after addressing the review on PR #6. The full API suite was re-run with no `500` responses and unchanged results.

| Check | Expected | Actual |
| --- | --- | --- |
| NUL character in a list name | `400` instead of a database error | Create and rename with `bad\u0000name` both return `400` with the list-name message |
| Development login from another machine | Refused even when enabled | Request to the machine's network address returned `404`; the same request from localhost still signs in (`302`) |
| Consistent multi-query reads | Detail and comparison queries share one snapshot; connections are always returned | 30 comparisons and 30 refused list reads in parallel all returned the expected status; afterwards all 10 pool connections were idle |
| Variants shown | Missing items and the reports table identify the package | Comparison shows "Whole Milk (Whole)"; reports show "Bread · Wonder · Classic White" and "Large Eggs · Dozen" |

Pending until the login routes are merged: repeat the ownership and role checks with real logins and the demo accounts.
