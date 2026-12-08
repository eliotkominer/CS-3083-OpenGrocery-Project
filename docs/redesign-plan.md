# OpenGrocery redesign plan

Approved December 7, 2026. This engineering plan records the agreed sequence and acceptance criteria. The local `HANDOVER.md` records development status. Design decisions are in the [design system](design-system.md). Verification results are in [evaluation.md](evaluation.md).

## Objective and release boundary

OpenGrocery helps shoppers compare the same packaged product by store and find the cheapest branch with full coverage for a shopping list. The administrator workspace supports the existing price-entry, product, store, and reporting workflows. The public and administrator experiences share controls and visual tokens.

Preserve UC01–UC15 and their verified baseline. The integrated application remains available for submission. Freeze the redesign by **6 p.m. Eastern on December 8, 2026**, preferably earlier, and reserve the remaining time for the private database backup, independent restoration, final documentation, and demo rehearsal. Defer unfinished or unverified work. Course submission and contribution records follow the applicable syllabus and instructor guidance. Git operations remain with the team.

## Approved sequence

| Phase | Scope | Acceptance |
| --- | --- | --- |
| **1. Shared foundation** | Light/dark tokens, compact brand and navigation, common buttons, fields and notices, responsive page widths, visible keyboard focus, and stable route focus. | One main landmark and a working skip link. Active, nested and role-specific navigation works at all target widths. Normal text and control contrast pass applicable WCAG checks. Loading routes receive focus without moving it when a filter alone changes. No document-level horizontal overflow. |
| **2. Public and customer experience** | Product cards, URL-backed search and category/brand filters. Automatic store search and selects. Responsive product comparisons and store pages. Authentication, customer Home, list management, and basket comparison. | Product cards identify exact packages and omit absent optional facts. Comparison cards show dollar amount, branch/address, and observation date together, including all tied lowest prices. Store selects apply immediately, text is debounced, and Clear, Back, Forward, and refresh keep filters predictable. Failed option loads and no matches have distinct recovery paths. Sign-in, registration, password rules, list roles, quantities, rename and delete confirmation, and session recovery continue to work. List 401 stays $11.25 at ALDI. List 402 shows missing Whole Milk at Target and ALDI without a partial total. |
| **3. Essential administrator workspace** | Desktop sidebar, compact mobile sections navigation, explicit return to public browsing, inventory-first product/store pages, on-demand editors, direct Record price/Add product/Add store actions, and responsive reports and basic existing report totals. | Every existing admin destination works. Quick actions open the correct form and preserve inventory context. Mobile editing shows package or branch identity beside the action. Invalid controls receive focus and an understandable notice. Current dates scope monthly activity only. Pending saves, account isolation, Home notices, other drafts, and newest-response ordering pass existing assertions and targeted checks. |
| **4. Branch-specific product details and history** | Add `/stores/:storeId/products/:productId` and a corresponding read-only endpoint. Show branch and package, latest price and date, chronological chart with exact observations, recorded min/max/count, and Compare across all stores. | Valid unknown IDs give 404, malformed IDs give 400, and known pairs with no records show a useful empty state. Zero-price, one-point, repeated, and equal-timestamp examples behave correctly. Back returns to an originating store or comparison with its filters. Direct links have a stable store fallback. The existing two observations for Walmart 101/Bananas provide a real example. |
| **5. Optional administrator improvements** | Inventory search/filters, package/branch/date/attribution inspection filters, richer dashboard details, and category/brand/unit suggestions. | Build after phase 4. Suggestions allow new valid values. Both attributed and unattributed observations and the global unpriced list stay accessible. Filtered no-match, initial empty, delayed, and failed states are distinguishable. Optional work ships only after verification. |

### Data and behavior contracts

- Reuse the current React, Express, and PostgreSQL stack. Use the existing routes and API contracts for phases 1–3. Use unfiltered store data to derive valid state/city options, so the available choices stay stable as the result list changes.
- Keep authentication, authorization, CSRF, session restoration, list ownership, account isolation, decimal validation, and existing database constraints. Keep the admin action state mounted across workspace navigation. A section allows one pending operation per account and preserves its existing refresh and notice semantics.
- Keep existing package IDs, branch IDs, original seed, history and NULL attribution intact. The history endpoint binds positive integer store/product IDs and exposes public package, branch, exact price and observation fields. Latest uses `observed_at DESC, price_record_id DESC`. Chronology uses both in ascending order. Preserve the original database-local timestamp and every observation. The chart shows observed points, with an accessible exact-value table. Shipping this endpoint requires no schema change.
- Apply only approved product scope. Cross-branch aggregate charts, direct catalog quick-add, external data collection, and product imagery are future work. Use existing observations or clearly labelled disposable history fixtures.

## Verification and handoff

- Finish one phase with passing checks before the next begins. Review actual Chromium renders at 320px, 393 × 852, 768px, 1280px, and 1440px in both appearances for the relevant pages. Inspect keyboard movement and focus, loading and errors, and compare the first screen with the audit. Retain the location of reviewed screenshots in the local handover.
- Run the original isolated PostgreSQL and Chromium regressions with their behavioral assertions intact. Update locators when navigation or labels intentionally move. Add targeted checks for URL filters, visible comparison data, editor focus, account and pending-save boundaries, and history chronology/navigation. Use a disposable instance for all data writes during verification.
- Run frontend lint, production build, and policy tests. Document commands, expected results, actual results, and coverage limitations. Do a final independent restore and team demo rehearsal on the chosen hand-in baseline.


