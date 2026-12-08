# Part 3 evaluation

These checks cover the core scope agreed on December 1, 2026. Eliot owns this evaluation. Historical runs are recorded separately from [integrated verification](#integrated-verification). The [overall status](#overall-status--december-8-2026) summarizes the evaluation requirements. The list-401 totals and missing coverage examples come from the seed. Tests that change or fault-inject data use disposable PostgreSQL.

| Case | Expected behavior to check |
| --- | --- |
| Restore the baseline | A fresh PostgreSQL database loads all seven tables and the seed. Confirm counts from the project context, run Q01–Q18, and save results with the environment and date. Independently restore the final backup. |
| Historical price | For bananas at store 101, current comparison uses $0.55. History retains $0.59. With two observations at the same time, Q04 selects the larger record ID. |
| Branch and package identity | Walmart's two branches remain separate. Same-name products with different package details remain distinguishable by product ID. |
| Missing observation | Papaya is discoverable with a clear unknown-price state. A recorded zero price, permitted by the DDL, is distinct from an absent observation. |
| Full-list comparison | For list 401, ALDI 103 is cheapest at $11.25. Stores 101, 102, and 104 total $12.67, $13.25, and $14.55 respectively. Quantities affect the total. |
| Incomplete and empty lists | For list 402, show the missing milk price at stores 102 and 103 and exclude both from cheapest-complete selection. An empty list gets its own message. |
| Registration and sessions | Test the demo accounts for both roles, duplicate email, bad password, and logout. Protected requests require a valid session after login and fail after logout. Each role lands on its own home page. |
| No administrator self-registration | Public registration only creates customers. A request that tries to register with the administrator role is rejected by the backend. |
| Authentication migration | Compare the existing rows and ownership links before and after migration `05`. Verify that PostgreSQL rejects duplicate normalized email identities directly, and that concurrent registrations produce one `201` and one `409`. |
| Registration validation and automatic login | Check malformed JSON, missing fields, password length and UTF-8 byte boundaries, blocklisted passwords, and whitespace preservation. A successful `201` contains only public user fields and gives immediate access to the customer's lists. Requests rejected by validation create no account or authenticated session. |
| Persistent, fixed session expiry | Restart the backend with the same session configuration and check that an unexpired session remains usable. Check that activity extends neither the cookie nor database deadline and that an expired session receives `401`. Verify `HttpOnly` and `SameSite=Lax` on both origins and `Secure` on HTTPS. |
| Temporary login removal | After real sign-in works for both roles, verify the former development login endpoint returns `404` after its router and flag are removed. |
| List ownership | Two customers can manage their own lists. Reading, editing, deleting, or comparing another owner's list is denied by the backend. Verify populated-list deletion and that failed changes preserve consistent data. |
| List quantities | Check positive decimal quantities, zero, negative input, and repeated products. Confirm one entry per list/product pair. |
| Authorized price entry | A customer cannot submit via a direct request. An admin can append a dated record. Reject invalid references and negative prices. Earlier observations are never changed or deleted, and history remains readable. |
| Product and store management | An admin can add and edit products and stores, and sees the full list after each change. A customer or signed-out request is denied by the backend. Reject missing required fields and references to a retailer that does not exist. |
| Reports and statistics | The admin reports page shows stores per retailer, average current prices across covered stores, and products per category, matching Q13, Q14, and Q16 on the seed. Customers cannot open it. |
| Schema changes | After the agreed schema changes, a fresh database still loads the seed. New lists, products, stores, and price records receive IDs without conflicts. |
| Messages | Each action shows a success or error message. After a failed action, the home page displays the error. |
| Input and display | Search and list names containing quotes or markup are handled as data. Verify bound SQL values, safe text rendering, and usable errors. |

For each executed check, record the date, tester, database state, steps, expected result, actual result, and evidence. Re-run failed cases after fixes and retain both observations. Every planned case now has a demonstrated result; see the [overall status](#overall-status--december-8-2026).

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

The ownership and role checks were repeated with real password logins on December 6; see [Real-login regression](#real-login-regression--december-6-2026).

## Authentication Phase 1 results · December 4, 2026

The checks used Node.js 26.3.0 and PostgreSQL 16. The development migration used the existing pre-05 backup and baseline. The broader API suite used a disposable, freshly seeded database and a local TLS reverse proxy.

| Check | Command or method | Actual result |
| --- | --- | --- |
| Apply migration 05 | `psql -X -w -v ON_ERROR_STOP=1 -f ../database/05_authentication_schema.sql` from `backend/` with the configured development connection | Committed once. Created the session table and expiry index and validated the canonical email check. |
| Compare the development baseline | A one-off manual script run from `backend/` hashed primary-key-ordered JSONB row text for each original table. | All seven counts and SHA-256 fingerprints matched after migration and again after API fixture cleanup. Direct SQL returned `23505` for a canonical duplicate and `23514` for uppercase and trailing-tab variants. |
| Validate registration and automatic sign-in | `node --test test/auth-phase1.test.js` from `backend/` | Passed. Invalid data and supplied admin role returned `400`. Exact 72-byte input succeeded and 73 bytes failed. Bcrypt cost was 12 and leading password spaces were preserved. Concurrent duplicates returned one `201` and one `409`. The new cookie was accepted on a protected list route and the old cookie was refused. |
| Verify persistent session expiry | Same Node test | Passed. The cookie and database had deadlines about 30 days out. The cookie worked after a backend restart. Activity sent no replacement cookie and left the stored deadline unchanged. An expired session returned `401`. |
| Fresh setup and Q01–Q18 | A one-off manual setup script ran `psql -X -w -v ON_ERROR_STOP=1` on scripts `01`, `02`, `04`, `05`, then `03`. | All scripts ran successfully. The seven table fingerprints matched the baseline. |
| API regressions and HTTPS | Same disposable harness | Passed catalog search, latest and missing prices, complete and incomplete baskets, list and item writes, ownership and role guards, and administrator reports. The HTTPS cookie carried `Secure`, `HttpOnly`, and `SameSite=Lax`. The local HTTP cookie omitted `Secure`. |
| Simulate a rejected session write | Same disposable harness with a temporary trigger that throws on session writes | The first fixture had a SQL syntax error before the test could execute. The corrected fixture returned `500` without a cookie and confirmed that registration removed its newly created account. |
| Build, lint, and runtime advisories | `npm run build` and `npm run lint` in `frontend/`. `npm audit --omit=dev` in `backend/`. | Build and lint passed. The backend audit reported zero vulnerabilities. |

At this point password login, logout, current-user retrieval, demo credentials, the registration form, and role-specific account screens were not yet built. Ownership and report regressions used local development sign-ins for the seeded users. Superseded: Phases 2 and 3 and the [real-login regression](#real-login-regression--december-6-2026) covered these with password login and in the browser.

## Authentication Phase 2 results · December 4, 2026

The checks used Node.js 26.3.0 and PostgreSQL 16. The development database was backed up before provisioning. The full suite and forced failures used a disposable PostgreSQL instance restored from that backup.

| Check | Command or method | Actual result |
| --- | --- | --- |
| Back up and provision | From `backend/`, a one-off manual script ran `pg_dump -w -Fc` and `pg_restore --list`. `node --env-file=.env.demo scripts/provisionDemoAccounts.js` ran migration `06`. The same manual script then compared the backup baseline. | Provisioned exactly three accounts. Bcrypt checks confirmed cost 12 and credential matches in memory. All seven row counts and domain or public-user fingerprints matched. |
| Development smoke tests and removal | `node --env-file=.env.demo --test test/auth.test.js` from `backend/` | The retirement test initially caught the live `302`. After the router and flag were removed, all seven checks passed, including `404` with the old flag deliberately set. |
| Isolated restore and rollback | One-off manual restore script run from `backend/` | Restored the pre-06 archive with `pg_restore --no-owner --no-privileges --exit-on-error`. Provisioning with one temporarily ineligible account rolled back all updates. Provisioning succeeded after the fixture was restored. |
| Complete integration suite | The same manual run used `node --env-file=.env.demo --test --test-concurrency=1 test/auth.test.js` plus one-off supplemental checks | 14 checks passed across two parent groups. Node reported 16 passes, zero failures, and zero skips. |
| Registration and password login | Main integration suite and supplemental timing check | Registration retained validation, duplicate handling, role enforcement, whitespace, and automatic sign-in. All three demo users signed in with passwords. Invalid credentials and a placeholder account returned the same `401`. Five timed samples per case after warm-up gave medians of 201 ms for a wrong password, 201 ms for an unknown email, and 202 ms for a placeholder. |
| Current user and sessions | Main integration suite | Customer and administrator responses contained only public fields. Anonymous, expired, deleted-account, and rotated-out sessions returned `401`. The database role took effect on the next request. A session survived restart and ordinary activity left its deadline fixed. |
| Logout, HTTPS, and failure paths | Main integration suite and supplemental TLS and fault-injection checks | Logout returned empty `204`, cleared the cookie, and invalidated just the current session. Repeat logout was safe. HTTPS issue and clearing cookies included the matching security attributes. A rejected session delete returned `500` and left the session valid for retry. |
| Registration recovery | Supplemental fault-injection check | A rejected session write returned `500` without an authenticated cookie. When account cleanup also failed, the account persisted. After storage recovered, another registration returned `409` and login with the original password returned `200`. |
| Catalog, lists, and reports | Main integration suite with password-authenticated demo sessions | Anonymous catalog and price comparison worked. Alex and Jordan could use their own lists and received `404` across owners. List and item writes, complete and incomplete price comparisons, and Morgan's reports passed. Role guards returned `403`. |
| Confidentiality and build checks | Log and response assertions, `npm run lint` and `npm run build` in `frontend/`, and `npm audit --omit=dev` in `backend/` | Observed application logs and response bodies omitted passwords, hashes, and session IDs. Lint and build passed, and the audit reported zero vulnerabilities. |

Registration cleanup remains a best-effort operation across account and session writes. Password login provides a recovery path if both the session write and the cleanup fail. Browser account screens were covered later in Phase 3. The final backup restore is recorded in the [overall status](#overall-status--december-8-2026). The timing check describes local samples under the test workload.

## Authentication Phase 3 results · December 4, 2026

The browser checks used Chromium 159.0.8154.6 with Vite, Express, and a disposable PostgreSQL 16 copy of the provisioned development database. The copy omitted development session rows and was discarded after the suite. The development database matched its saved fingerprints afterward. No migration or seed script ran during these checks.

| Check | Executed command | Actual result |
| --- | --- | --- |
| Frontend policy tests | `node --test --test-isolation=none frontend/test/auth-rules.test.js` from the repository root | 2 passed. Role-specific continuation rejects external and unauthorized destinations. Registration counts Unicode code points and UTF-8 bytes without trimming. |
| Frontend checks | `npm run lint` and `npm run build` from `frontend/` | Both passed. The first lint run flagged a missing error cause in network recovery. The corrected handler preserves the cause and shows a plain-language message. |
| Browser integration | One-off manual Playwright run against both servers. The committed `backend/test/run-isolated-auth.sh --browser` later replaced it. | 14 scenarios passed, including real demo sign-ins and forced transport or database failures with isolated fixtures. |
| Backend regression | The same manual run used `node --env-file=.env.demo --test --test-concurrency=1 test/auth.test.js` plus one-off supplemental checks | 14 checks passed. Node counted 16 entries with the two parent groups and reported zero failures or skips. |
| Development data | One-off manual fingerprint check from `backend/` | Seven domain and public-user fingerprints matched. The three provisioned passwords still verified privately at cost 12. |

| Browser workflow | Observed result |
| --- | --- |
| Anonymous catalog and protected routes | Search, latest price, and missing-price views worked. Direct customer and administrator routes went to login. No expiry warning appeared for an anonymous visit. |
| Registration and login | Native required fields, password length and byte feedback, visibility toggle, backend validation, and duplicate email worked. A pending registration disabled resubmission. The successful account opened its customer home and had an empty list overview. Login preserved whitespace and displayed the generic credential error. |
| Customer and administrator access | Alex and Jordan resumed allowed list pages in independent contexts. Cross-owner requests showed the list-not-found error. An actual `403` kept the displayed account signed in. List and item changes and complete and incomplete price comparison passed. Morgan opened the administrator home and date-filtered reports and received access denied on customer pages. |
| Session restoration and failures | Content stayed hidden during the initial check. Refresh, closing and reopening a persistent browser profile, and restarting Express restored the same session without extending its deadline. Failed session checks allowed retry. An interrupted login and both network and store logout failures displayed errors. Confirmed logout cleared the cookie and redirecting to a protected URL required login. |
| Account changes and expiry | An old list mutation response could neither navigate nor show its notice after an account switch. Tabs sharing a cookie revalidated after logout and sign-in. Expiring an active session produced a login notice. |
| Accessibility and regression | Desktop and mobile forms and home pages fit the tested viewports. Required inputs had associated labels, keyboard focus was visible, error feedback used live regions, and no page JavaScript errors were observed. Browser storage and console checks found no authentication secrets. |

At this point the security review found that cookie-authenticated writes had no server-side Origin or CSRF-token check. The JSON request requirements on registration, login, and list writes limit ordinary cross-origin form submissions. Logout accepts a simple POST, which leaves a forced-logout risk from an untrusted same-site origin. This was identified by inspecting the route and cookie configuration. Superseded: CSRF tokens were added before PR #7 merged and are covered in the hardening results. [SameSite cookie behavior](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie#samesitesamesite-value)

Browser verification covered Chromium and representative desktop and mobile widths. A screen-reader run and other browser engines were not tested. The four local screenshots show login, registration, customer home, and administrator home.

## Authentication hardening results

The hardening run used Node.js 26.3.0, PostgreSQL 16.15, and Chromium 159.0.8154.6 through Playwright 1.66.0-alpha-2026-11-18. [Reproduction steps](../README.md#verify-authentication-and-administrator-management)

| Check | Executed | Result |
| --- | --- | --- |
| Fresh setup and Q01–Q18 | `PLAYWRIGHT_MODULE=<absolute module path> bash backend/test/run-isolated-auth.sh --browser` from the repository root. The harness uses `psql -X -w -v ON_ERROR_STOP=1` with historical schema, seed, and query files. | Fresh setup through `07` and all 18 original SQL queries ran successfully in a disposable database. |
| Migration `07` | `node --test test/auth-schema.test.js` within the harness | **4 checks passed** (5 Node entries with the parent group). Verified valid and invalid cookie deadlines, preserved indexes, the repeated New York hour under UTC and New York, actual session store set/get/prune, canonical SQL email validation including U+FEFF and nonbreaking spaces, and duplicate rejection. |
| Authentication, API, and TLS | `node --env-file=.env.demo --test --test-concurrency=1 test/auth.test.js test/auth-faults.test.js` within the harness | **16 checks passed** (18 Node entries with parent groups). Covered anonymous bootstrap, invalid and wrong-session tokens, session and token rotation, legacy restoration, fixed expiry, independent sessions, registration interleaving, and HTTPS cookies. Rejected writes left accounts, sessions, lists, and items unaffected. The retired development endpoint returned `404`. |
| Chromium integration | `frontend/test/auth-browser.mjs` within the harness | **17 scenarios passed**. Covered registration recovery, same-site different-port `403` and cross-site `401`, stale write rejection without replay after account switch, session restoration after refresh, profile reopening and backend restart, list and item mutations, store totals, administrator reports, and role checks. |
| Frontend policy, lint, and production build | `node --test --test-isolation=none test/auth-rules.test.js`, `npm run lint`, and `npm run build` from `frontend/` | **2 policy checks passed**. Lint and build passed. |
| Backend dependency audit | `npm audit --omit=dev` from `backend/` | Zero vulnerabilities reported by npm. |
| Development migration and backup | From `backend/`, a one-off manual script checked the pre-07 schema, audited four account emails, created a private `pg_dump -w -Fc` archive, and validated its catalog with `pg_restore --list`. The script applied the transaction in migration `07` once. | The new check and absolute expiry type are active. The email unique constraint and both session indexes remain. All seven original table fingerprints matched. There were zero development session rows to migrate. |
| Development comparison after regression | One-off manual fingerprint and login checks from `backend/` | All seven complete pre-07 fingerprints still matched. Row counts were 3 retailers, 4 stores, 12 products, 4 users, 3 lists, 37 price records, and 10 items. The three seeded demo logins still matched their cost-12 hashes privately. |

The deterministic registration race held the first attempted session write while a second session signed in. When the first write failed, registration returned `201 { signInRequired: true }`. The independent login remained authenticated, a later sign-in worked, and equivalent registration returned `409`. Chromium confirmed that the form redirected to login with the account-created message.

The same race fixture counted **two writes** for one successful sign-in. The first acknowledges persistence before the handler can return success. Express writes the regenerated session again during response finalization. We retained the explicit acknowledgement as a nonblocking tradeoff.

Browser verification used local Chromium. Firefox, Safari, and screen reader behavior remain unverified. The HTTPS checks exercised the API behind a local trusted proxy. The pre-07 archive's catalog was validated.

## Administrator price and product management results

The December 6, 2026 run used Node.js 26.3.0, PostgreSQL 16.15, and Chromium 159.0.8154.6. The harness used a disposable PostgreSQL cluster, disposable domain records, and the isolated demo accounts. It discarded the cluster at exit. [Reproduction commands](../README.md#verify-authentication-and-administrator-management)

| Check | Executed command or suite | Result |
| --- | --- | --- |
| Fresh setup and historical SQL | `PLAYWRIGHT_MODULE=… ADMIN_SCREENSHOT_DIR=… bash backend/test/run-isolated-auth.sh --browser` from the repository root. The runner uses `psql -X -w -v ON_ERROR_STOP=1` on scripts `01`, `02`, `04`, `05`, then the provisioning and migration-test scripts for `06` and `07`, then `03`. | Fresh setup through migration `07` and all **18** original queries passed. |
| Migration regression | `node --test test/auth-schema.test.js` in the harness | **4** checks passed, **5** Node entries including the parent group. |
| Authentication, API, and fault regression | `node --env-file=.env.demo --test --test-concurrency=1 test/auth.test.js test/auth-faults.test.js` in the harness | **16** checks passed, **18** Node entries including parent groups. Covers registration, login, logout, session expiry and restart, CSRF, role and ownership checks, public catalog, shopping lists, reports, TLS, and persistence failure recovery. |
| Authentication Chromium regression | `frontend/test/auth-browser.mjs` in the harness | **17** scenarios passed, including authenticated list and item changes, whole-list comparison, and administrator reports. |
| Administrator Chromium integration | `frontend/test/admin-management-browser.mjs` in the harness | **9** scenarios passed. Morgan used both pages and reports. Alex and Jordan were denied access. Price and product changes appeared in the public views. The failure notice appeared in the price form and on Home after a visit to the public catalog. Viewports at 1280, 390, and 320 CSS px fit, and the inspection table scrolled by keyboard at 390 px. |
| Administrator API and database checks | `node --env-file=.env.demo --test test/admin-management.test.js` in the harness | **14** checks passed, **15** Node entries including the parent group. |
| Frontend policy, lint, and production build | `node --test --test-isolation=none frontend/test/auth-rules.test.js` from the root. `npm run lint` and `npm run build` from `frontend/`. | **2** policy checks passed. Lint and the production build passed. |

| Use case | Representative observed outcome |
| --- | --- |
| UC11 · price entry | The API accepted zero and generated an ID, used the database timestamp default when omitted, and preserved supplied microseconds. A spoofed submitter field left Morgan as the submitter. Unknown references gave `404`. Invalid bodies, dates, IDs, and decimal values gave `400`, including raw numeric literals that would round to an apparently valid value during ordinary JSON parsing. A newer observation won, an older one left the latest price in place, and the greater record ID won a timestamp tie. Prior observations matched their original values. |
| UC12 · price inspection | The API retained historical Alex and Jordan attribution, put NULL submitters in a separate array, and returned no private account fields. Whole Milk's missing branches left it out of the products-without-prices result. A new product left that result after its first observation. The API returned empty arrays when each group had no matches. Chromium displayed Morgan's newly inserted observation and an existing customer observation. |
| UC13 · products | Generated IDs, nullable optional metadata, full catalog refresh, and public reads passed. The application rejected invalid sizes, malformed requests, and invalid or overlength text. A 100-character Unicode variant was accepted. Apostrophes and markup characters were stored as literal text. A partial edit retained product ID, shopping-list references, and price history. Chromium showed both save messages and a real validation error. |
| Authorization | Signed-out requests returned `401`. Both existing customer accounts received `403` across protected reads and writes. Missing, incorrect, or wrong-session CSRF tokens returned `403` on every new mutation. The browser hid administrator navigation from customers. |

The first run exposed a request-interception race in the new browser test. A one-use interception fixed the test, and the final run passed with zero failures and zero skips. Four local screenshots show price entry, attributed observations, product management, and mobile price entry using disposable data. Browser verification covers Chromium. Firefox, Safari, and screen readers were not tested. The increment uses the existing database schema and dependency set.

## Administrator save navigation regression

The December 6 follow-up exercised delayed requests against the running application and a disposable PostgreSQL database. Screenshots were disabled for this run.

| Executed command | Observed result |
| --- | --- |
| `PLAYWRIGHT_MODULE=… bash backend/test/run-isolated-auth.sh --browser` | **65** named checks and scenarios passed. The administrator browser suite passed **14** scenarios, including **5** new delayed-response cases. The run also passed 17 authentication browser scenarios, 14 administrator API checks, 16 authentication API/TLS/fault checks, 4 migration checks, and Q01–Q18. |
| `node --test --test-isolation=none frontend/test/auth-rules.test.js` | **2** checks passed. |
| `npm run lint` and `npm run build -- --outDir <temporary directory> --emptyOutDir` from `frontend/` | Both passed. |

| Scenario | Observed result |
| --- | --- |
| Pending price POST, then Home and back | The reopened submit button remained disabled. The `201` refreshed inspection with one matching observation. The success notice remained visible on Home and on return. |
| Pending product POST, then the public catalog and back | The reopened form blocked submission. The `201` refreshed the product list with one matching product and showed the success notice. |
| Pending product PATCH, then Home and back | The reopened form and catalog edit controls remained disabled. The `200` refreshed the corrected row and preserved the product URL. |
| Price `400` received on Home | Home and the price form displayed the API validation message. The form was available again after the request settled. |
| Logout and another administrator signs in before the first save response arrives | The new account's form remained available. The old success message stayed absent on Home and in the product form. The already committed product was visible as catalog data. |

The save state is held in memory for in-app navigation in the same tab. A full page reload resets browser feedback. Form drafts remain page-local.

## Real-login regression · December 6, 2026

The historical run used a fresh PostgreSQL 18 database with `01`, `02`, `04`, `05`, demo password provisioning through `06`, and migration `07`. After PR #7 merged, `curl` used password-authenticated sessions and CSRF tokens for Alex, Jordan, and Morgan. The December 2 checks had used the retired development login.

| Check | Expected | Actual |
| --- | --- | --- |
| Demo logins | All three accounts sign in; a wrong password is refused | `200` with a token for each; wrong password `401` "Invalid email or password" |
| Retired development login | Gone even with the old flag set | `/api/dev/login/301` → `404` with `ENABLE_DEV_LOGIN=true` |
| List ownership | Alex reads his own lists only | `/api/lists` shows list 401; Jordan's list 402 → `404` |
| Full-list comparison | List 401 totals unchanged | ALDI 103 $11.25, Walmart 101 $12.67, Target 102 $13.25, Walmart 104 $14.55 |
| CSRF on list writes | A write needs the session's own token | No token → `403` `CSRF_INVALID`; Alex's token used with Jordan's cookie → `403`; with the right token, create `201`, add item `201`, delete `204` |
| Cross-owner write | Jordan cannot delete Alex's new list | `404`, list unchanged |
| Roles | Reports for Morgan only | Morgan `200`; Alex `403` |
| No administrator self-registration | Registration with a role is refused | `400` "Registration cannot specify a role" |
| Logout | The session stops working | `204`, then `/api/lists` → `401` |
| Browser | Each demo account reaches its home and data | Alex sees "Weekly Groceries", Jordan "Breakfast Groceries", Morgan's reports load; a wrong password shows the error |

## Store lookup and management results · December 6, 2026

The original PR #8 run used the same PostgreSQL 18 setup. Stores created by these checks were removed afterward and the store ID counter was reset to 105. The checks used `curl` against every store route and Chromium at desktop and phone widths through `/stores`, `/stores/:storeId`, and `/admin/stores` as a signed-out visitor, Alex, and Morgan. The [PR #8 re-test](#store-re-test-after-review--december-6-2026) replaced the one-off scripts with repository tests and replaced the route-level duplicate lock with migration `08`.

| Check | Expected | Actual |
| --- | --- | --- |
| All stores (Q01) | Four stores, by retailer then ID | ALDI 103, Target 102, Walmart 101, Walmart 104 |
| Retailer counts (Q13) | Walmart 2, ALDI 1, Target 1 | As expected, in the API and the retailer filter |
| City and state (Q18) | `albany` + `ny` finds the three Albany stores | Stores 101, 102, 103; the page reads "3 stores match" and keeps the filters in the URL |
| Text search and retailer filter | `BROOK` finds store 104; Walmart finds 101 and 104 | As expected; no match shows "No stores match these filters." |
| Search text with `%` | Treated as a literal character, not a wildcard | 0 stores |
| Invalid filters | `400` with a message | State `New York`, retailer `abc`, and a repeated `search` all `400`; the page explains the state format |
| One store's latest prices | Store 101 lists 11 products; bananas at the current $0.55, not the older $0.59 | As expected |
| Unknown or invalid store | `404` / `400` | `/stores/999` "This store does not exist."; `/stores/abc` "That is not a valid store ID." |
| Store with no prices | Its own message | "No prices have been recorded at this store yet." |
| Add a store | `201`, next ID, state upper-cased, coordinates kept | Store 105, `NY`, `40.734000`/`-73.990000`; page shows "Added store 105: …", the full list grows to 5, and the form clears |
| Duplicate address | `409` for the same retailer and address in any case | `409` "This retailer already has a store at that address" for a new store and for an edit onto store 104's address |
| Simultaneous duplicates | Exactly one of five identical requests succeeds | One `201`, four `409`; one row in the database |
| Edit a store | `200`; blank branch becomes `NULL`; coordinates can be cleared | As expected; the editor closes and the public lookup finds the new name |
| Invalid store input | `400` for each | State `New York`, ZIP `1001`, a latitude without a longitude, latitude 91, longitude with 7 decimals, a blank street, a NUL character, a 101-character city, and retailer 99 |
| Unknown store edit | `404` | `/999` `404`; `/abc` `400`; the unsupported `PUT` method `404` |
| Markup and quotes | Stored and shown as plain text | Branch `<b>O'Brien"s</b>` saved and returned unchanged |
| Access | Only administrators write | Customer `403`, signed out `401`, missing token `403` `CSRF_INVALID`; in the browser, Alex gets "Access denied" at `/admin/stores` and a signed-out visitor is sent to login |
| Navigation | Stores link for everyone; management for administrators | "Stores" in every navigation bar; "Manage stores" for Morgan only; both homes link to the new pages |
| Regression | Existing suites unaffected | Alp's isolated harness with `--browser`: 5 schema checks, 18 API checks, and 17 browser scenarios passed. Frontend lint, build, and 2 policy checks passed |

### Store re-test after review · December 6, 2026

The PR #8 re-test covered the PostgreSQL address index, full list reloads after saves, preservation of open edit forms, lookup error messages, and retailer-load failures. The following commands and outcomes describe PR #8 before integration.

**Reproduce:** from the repository root, with the private demo file in place:

```sh
PLAYWRIGHT_MODULE="$test_tools/node_modules/playwright" bash backend/test/run-isolated-auth.sh --browser
```

`$test_tools` is set up as in the [README](../README.md#verify-authentication-and-administrator-management). The PR #8 harness applied `08` to its disposable database and ran the store API and browser scenarios with the authentication suites. The integrated harness also includes the administrator price and product suites.

| Check | Command or method | Result |
| --- | --- | --- |
| Migration `08` on Eliot's development database | `psql -X -d opengrocery_dev -v ON_ERROR_STOP=1 -f database/08_store_address_uniqueness.sql` | Applied. The index existed and the four stores were unchanged. |
| Migration `08` with existing duplicates | A scratch database with the seed plus a second Walmart at 123 Example Street in different case and spacing | Stopped with "Resolve duplicate store addresses before applying migration 08: retailer 1: stores 101, 105"; no index and no row changed. After deleting store 105 it applied, and a direct duplicate `INSERT` failed with `23505` |
| Store API | `backend/test/stores.test.js` in the harness | **15** checks passed (16 Node entries with the parent): Q01, Q13, and Q18 results; filters and their errors; store 101's 11 latest prices with bananas at $0.55; add, edit, clearing fields, markup stored as text; duplicate `409` for adds and edits; one `201` and four `409` for five simultaneous identical adds; every invalid field `400`; unknown store `404`; customer `403`, signed out `401`, missing token `403` `CSRF_INVALID`; direct SQL duplicate rejected by the index |
| Store pages in Chromium | `frontend/test/stores-browser.mjs` in the harness | **11** scenarios passed: lookup filters kept in the URL; empty results; the server's message for an invalid state; a forced `500` from `/api/retailers` disables only the retailer filter; store page and bad IDs; access for visitors and customers; after adding a store the list is fetched again (5 stores), the add form clears, and an unrelated open edit form keeps its unsaved text; a duplicate shows the `409` message; saving one edit closes only that form; the public lookup shows the edited store; two saves in a row whose first list refresh is held back until the second has been applied, where the older list is ignored when it arrives. No page JavaScript errors |
| Second review: request ordering | The held-refresh scenario, run once against the previous `useApiData` | Failed as expected: the older list replaced the newer one. Passed after `useApiData` numbered its requests and applied only the newest |
| Second review: test isolation | `node --env-file=.env.demo --test test/stores.test.js` and `node --env-file=.env.demo ../frontend/test/stores-browser.mjs` from `backend/`, outside the harness, with `backend/.env` pointing at the development database | Both stopped with "Run using the isolated test script" before starting a server or writing; the development database kept its 4 stores. The browser test also stops if ports 3001 or 5179 are already in use; the API test starts its backend on a free port of its own |
| Regression | The same harness run | Migration `07` test: 5 Node entries passed. Authentication and API: 18 passed. Authentication browser: 17 scenarios passed |
| Frontend checks | `npm run lint`, `npm run build`, and `node --test test/auth-rules.test.js` in `frontend/` | Passed; 2 policy checks |

## Integrated verification

The final combined run on December 6, 2026 used Node.js 26.3.0, PostgreSQL 16.15, Chromium 159.0.8154.6, and Playwright 1.66.0-alpha-2026-11-18. Run from the repository root with the private demo configuration and Playwright module described in the [setup guide](../README.md#verify-authentication-and-administrator-management).

```sh
PLAYWRIGHT_MODULE="$test_tools/node_modules/playwright" bash backend/test/run-isolated-auth.sh --browser
node --test --test-isolation=none frontend/test/auth-rules.test.js
```

| Check | Executed command or suite | Observed result |
| --- | --- | --- |
| Isolation before database mutations | `node --test test/isolation.test.js` at harness startup | **4 checks passed**. Ambient and mismatched database targets were refused. A bound non-HTTP port was detected. An unrelated HTTP `200` could not establish readiness, and the spawned process proved readiness. Both store entry points also rejected an explicit non-disposable database target before startup when invoked separately. |
| Setup, historical queries, and migrations | Harness fresh setup and `03_queries_and_results.sql`; `node --test test/auth-schema.test.js` and `node --test test/store-schema.test.js` | Fresh setup through `08` and all **18** historical queries passed. Migration `07` had **4 checks** (5 Node entries). Migration `08` had **3 checks** (4 Node entries). Duplicate preflight preserved rows and left the index absent. Applying `08` created the valid unique index without changing store rows or price history. Direct duplicate inserts and updates returned `23505`. |
| Authentication, lists, reports, TLS, and fault handling | `node --env-file=.env.demo --test --test-concurrency=1 test/auth.test.js test/auth-faults.test.js` and `frontend/test/auth-browser.mjs` within the harness | **16 API and fault checks** (18 Node entries) and **17 Chromium scenarios** passed, including list comparison, ownership, and role-specific reports. Successful sign-in still produced two session writes in the existing diagnostic. |
| Store API | `node --env-file=.env.demo --test test/stores.test.js` within the harness | **16 checks passed** (17 Node entries). Five simultaneous duplicate creates produced one `201` and four `409`s. Raw JSON numeric literals that would round to valid values were rejected. The suite also passed authorization, CSRF, lookup, and store-edit checks. |
| Administrator prices and products | `frontend/test/admin-management-browser.mjs` and `node --env-file=.env.demo --test test/admin-management.test.js` within the harness | **14 Chromium scenarios** and **14 API checks** (15 Node entries) passed. The empty-results API test ran last. |
| Integrated stores, products, and prices | `frontend/test/stores-browser.mjs` within the harness | **15 Chromium scenarios passed**. Morgan's pending store save survived navigation. The new store appeared in price entry. The new product's price appeared in both public views and retained its product ID, store ID, submitter, and amount after metadata edits. Anonymous and customer mutations were refused. Other edit drafts survived refresh, store errors appeared on Home, and a late save could not update feedback for a different account. A delayed older refresh could neither overwrite the newer list nor clear the warning from a newer failed refresh. |
| Frontend checks | Policy command above, `npm run lint`, and `npm run build -- --outDir <temporary directory> --emptyOutDir` from `frontend/` | **2 policy checks passed**. Lint and the production build exited successfully. |

The final harness exited successfully with zero failures and zero skips. Early browser runs exposed two test setup issues. The Home-feedback check remounted a draft before its in-page assertion, and exact label matching included the visually rendered required marker. The scenario order and accessible-name selectors were corrected before the successful focused and combined runs. Browser evidence covers Chromium. Later results are in the [final verification](#final-verification--december-8-2026).

## Overall status · December 8, 2026

| Planned case | Status |
| --- | --- |
| Restore the baseline | Done for the fresh setup (all scripts and Q01–Q18). The final backup was made and restored independently; see the [README](../README.md#back-up-and-restore-the-final-database) backup section |
| Historical price | Done: bananas at store 101 use $0.55 in single-product comparison and on the store page |
| Branch and package identity | Done: Walmart 101 and 104 stay separate in lookup, comparison, and reports; variants are shown |
| Missing observation | Done: Papaya shows "No recorded price"; incomplete stores are listed as missing items |
| Full-list comparison | Done, re-run with real logins |
| Incomplete and empty lists | Done |
| Registration and sessions | Done in the authentication results and the real-login regression |
| No administrator self-registration | Done |
| Authentication migration | Done in the Phase 1 and hardening results |
| Registration validation and automatic login | Done in the Phase 2 results |
| Persistent, fixed session expiry | Done in the Phase 2 and hardening results |
| Temporary login removal | Done: `404` with the flag set |
| List ownership | Done, re-run with real logins |
| List quantities | Done |
| Authorized price entry | Done in the administrator API and browser results. Integrated coverage includes selecting a newly created branch. Times more than five minutes in the future are refused |
| Product and store management | Done in their API and browser runs. Integrated coverage includes metadata edits and retained price references |
| Reports and statistics | Done |
| Schema changes | Done: new lists, stores, and price records receive IDs after the seed's; migration `08` rejects duplicate store addresses and refuses to run over existing duplicates |
| Messages | Done. Customer Home shows the last failed list action and administrator Home shows failed saves |
| Input and display | Done for list names, server-side product search, and store fields |

## Local redesign candidate verification · December 7, 2026

The candidate was evaluated separately from the integrated submission baseline. The December 7 baseline run passed 46 Chromium scenarios and 63 Node test entries. Candidate checks ran on Node.js 26.3.0, fresh PostgreSQL 16.15 instances, and Chromium with temporary HTTP loopback ports. The original schema, migrations, seed data, dependency manifests, and lockfiles matched the candidate byte for byte.

The milestone checks were one-off manual Chromium runs with focused scripts that are not in the repository. Their lasting assertions are in the committed browser suites. The harness consumes the private demo configuration by path. Historical browser captures use the original observations. Tie, zero-price, and maximum-value cases use fixtures scoped to the disposable verification database.

| Executed command | Expected outcome | Observed outcome |
| --- | --- | --- |
| Milestone 1 browser run | Accessible navigation and reflow | Skip link, keyboard disclosure, Escape, active route, delayed route focus, and responsive layout passed at the foundation milestone. |
| Milestone 2 browser runs | Complete shopper workflows and stable filters | Catalog facets, store auto-apply, reload, clear and return paths, mobile prices, authentication, list quantities, and origin navigation passed. The complete example showed ALDI at $11.25. The incomplete example named Whole Milk at both affected branches. |
| Milestone 3 browser run | Administrator actions, forms, and reports support desktop and mobile workflows | Home quick actions opened the intended forms. Inventory identity and Edit stayed together at 320px. Cancel returned focus, invalid price submission produced feedback before any write, and the hovered primary action passed the contrast check. A date range with no monthly observations preserved the overall count and current-price report. |
| Milestone 4 browser run | History preserves exact observations and origin | Walmart 101 bananas showed $0.59 followed by $0.55. The API and the browser covered distinct branches, equal timestamps, repeated values, $0.00, single and empty histories, and refresh and direct-link navigation. The 320px check also passed with 100-character package and branch names and a valid $99999999.99 price. |
| Milestone 5 browser run | Admin inspection and suggestions retain existing behavior | Inventory search, filters, a new unit value, retained store drafts, inclusive price dates, attribution, and the unpriced inventory passed. Product, store, and price fit before lateral scrolling at 320px and 393px. A price save refreshed results while preserving filter selection and focus. |
| Accessibility scan with axe-core | Scan representative loaded states with axe-core WCAG rules | **36 scans** at 393px dark and 1440px light reported zero violations for the selected WCAG 2.2 AA tags. The scan included the failed retailer filter and the list editor with its delete control. |
| `bash backend/test/run-isolated-auth.sh --browser` on alternate loopback ports | Preserve the combined regression and include the history API case | **46 Chromium scenarios** and **64 Node test entries** passed with zero failures and zero skips. The combined suites retained the original role, ownership, CSRF, numeric validation, historical references, delayed-save, and refresh-order assertions. |
| `node --test --test-isolation=none frontend/test/auth-rules.test.js` | Preserve login continuation and password constraints | **2 checks passed**. |
| `npm --prefix frontend run lint` and `npm --prefix frontend run build -- --outDir <temporary directory> --emptyOutDir` | Lint and compile the candidate | Both exited successfully. |

Rendered screenshots were reviewed at each milestone. Targeted reflow checks used 320, 393, 768, 1280, and 1440 CSS pixels in light and dark appearances. Final screenshot review caught low hover contrast and clipped observation amounts. Both were corrected, and the existing keyboard-scroll check passed. Browser coverage used Chromium emulation. Physical devices, browser zoom, and screen readers were not tested.

## Redesign integration verification · December 8, 2026

The maintainer reported manual visual acceptance of the frozen candidate before integration. The integrated application and tests matched the accepted files byte for byte. Checksums taken before and after the transfer matched for SQL files 01–08, including the seed, and both dependency manifests and lockfiles.

| Executed command or check | Observed result |
| --- | --- |
| `bash backend/test/run-isolated-auth.sh --browser` | **46 Chromium scenarios** and **64 Node test entries** passed with zero failures or skips. The harness used disposable PostgreSQL and ran Q01–Q18, the original combined regressions, and the new branch price history API check. |
| `node --test --test-isolation=none frontend/test/auth-rules.test.js` | **2 checks passed** for sign-in continuation and password constraints. |
| `npm --prefix frontend run lint` | Passed. |
| `npm --prefix frontend run build -- --outDir <temporary directory> --emptyOutDir` | Passed. Built assets matched the verified frozen candidate byte for byte. |

The combined suite ran from a temporary mirror of the integrated repository because port 3001 was occupied. The mirror assigned alternate ports to the browser runners and Vite proxy. Policy tests, lint, and build ran from the project root.

## Final verification · December 8, 2026

This run covered `main` with the final fix branch (server-side product search, customer Home failure notices, and the future price-time limit). From the repository root, with the private demo configuration described in the [README](../README.md#verify-authentication-and-administrator-management):

```sh
PLAYWRIGHT_MODULE="$test_tools/node_modules/playwright" bash backend/test/run-isolated-auth.sh --browser
```

| Suite | Node test entries or scenarios |
| --- | --- |
| Isolation | 4 |
| Migration `07` | 5 |
| Migration `08` | 4 |
| Authentication, API, TLS, and faults | 18 |
| Store API | 17 |
| Store price history API | 1 |
| Administrator API | 16 |
| **Node total** | **65** |
| Authentication Chromium | 19 |
| Administrator Chromium | 14 |
| Store Chromium | 15 |
| **Chromium total** | **48** |

All passed with zero failures and zero skips. Fresh setup through migration `08` and Q01–Q18 also passed. The four frontend unit tests (`frontend/test/auth-rules.test.js` and `frontend/test/customer-actions.test.js`) passed, as did frontend lint and the production build.

The two newest Chromium scenarios cover a product search that is still loading, which must not show the previous query's results, and customer Home's failed-action notice across sign-out and sign-in. The search scenario failed against the earlier catalog, and the session-scope unit test failed against the earlier customer Home logic.

The final database backup and its independent restore check are described in the [README](../README.md#back-up-and-restore-the-final-database) backup section. Demo rehearsal on both computers is still to be done by the team.
