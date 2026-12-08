# OpenGrocery shared technical contract

Session, authentication, passwords, demo accounts, schema changes, and error conventions

*Initial agreement December 1, 2026. Authentication decisions revised December 4. Administrator management and public store APIs recorded December 6.*

The browser supports customer sign-up, password login, session restoration, role-specific home pages, and logout. Alex, Jordan, and Morgan use provisioned passwords.

## 1. Session Contents

- Use `express-session` with the PostgreSQL-backed `connect-pg-simple` store and the existing database pool. `SESSION_SECRET` lives in `backend/.env`.
- The `opengrocery.sid` cookie is always `HttpOnly` and `SameSite=Lax`. Express sets `Secure` when it detects HTTPS. For TLS termination, configure `TRUST_PROXY` with the trusted proxy address or subnet and set the forwarded protocol at the proxy.
- An authenticated session expires 30 days after successful registration or login. Disabling rolling cookies and store touches keeps both deadlines fixed. PostgreSQL stores the deadline as `timestamptz`. Active sessions survive a backend restart with the same session secret. Anonymous sessions issued for CSRF expire after ten minutes.
- The session JSON stores one random `csrfToken`, with `userId` (a number) and `role` (`"customer"` or `"admin"`) added on authentication. Registration and login discard the previous session and rotate its identifier and token. Logout destroys the active session and its token.
- `requireLogin` and `requireRole` in `backend/src/middleware/auth.js` reload the user from the database on protected requests and expose it as `req.user`.

## 2. Login and Sign-Up API Responses

- `GET /api/auth/csrf`
  - `200` — `{ csrfToken, authenticated }`. Creates a short-lived anonymous session when needed. On an active authenticated session it returns the current token without extending expiry.
- `POST /api/auth/register` — `{name, email, password}`
  - `201` — `{ user, csrfToken }` and a fresh persisted session. If account creation committed but automatic sign-in failed, `201` returns `{ signInRequired: true }` and the account remains available for password login. Registration always creates a `"customer"` account. Supplying a `role` field returns `400`.
  - Trim and lowercase email consistently for registration, login, and demo provisioning. PostgreSQL enforces uniqueness for that email identity. A duplicate returns `409`.
- `POST /api/auth/login` — `{email, password}`
  - `200` — `{ user, csrfToken }` and a fresh persisted session. Missing or malformed fields return `400`. Invalid credentials return `401` with the message `"Invalid email or password"`.
- `POST /api/auth/logout`
  - `204` and an expired cookie after the store confirms deletion. Repeating logout without an active session returns `401`. A store failure returns `500` so the client can retry.
- `GET /api/auth/me`
  - `200` — `{ user, csrfToken }` with the current user fields from PostgreSQL. The endpoint restores a missing token for a legacy authenticated session without extending its deadline. Anonymous, expired, and deleted-account sessions return `401`.

`user = { user_id, name, email, role }`. Auth routes set `Cache-Control: no-store`. Tokens stay in the response body and the `X-CSRF-Token` request header. Keep them out of logs, URLs, and persistent browser storage.

After loading the session, Express checks every API method except `GET`, `HEAD`, and `OPTIONS` before parsing the body or dispatching the handler. Login and registration require the token from the current session, including anonymous sessions. All other writes require an authenticated session and its token. The check rejects missing, malformed, duplicate, mismatched, and stale tokens with `403` and `code: "CSRF_INVALID"`. It compares well-formed tokens in constant time. A write other than login or registration without an active authenticated session returns `401`. Role and ownership checks still run in the appropriate handlers. Browser requests stay same-origin through the Vite proxy or deployment reverse proxy. The API grants no cross-origin browser access.

## 3. Password Hashing

Use `bcryptjs` at cost 12. New passwords require at least 15 Unicode code points and at most 72 UTF-8 bytes. The local blocklist is compared case-insensitively after trimming. Hash and compare the original password with whitespace intact. Login runs one cost-12 comparison against a process-local fallback for missing accounts or unusable hashes. The duplicate-registration `409` separately indicates that the email is already in use.

## 4. Demo Accounts

The [provisioning script](../backend/scripts/provisionDemoAccounts.js) validates and hashes private inputs, then runs [migration `06`](../database/06_demo_accounts.sql) in a transaction. It updates the existing seeded accounts only while they have placeholders.

- Alex (301), customer
- Jordan (302), customer
- Morgan (304), admin

The account IDs preserve list ownership and historical price attribution. The two customer accounts support cross-owner access checks. Store and share credentials through the team's private password manager. [Provisioning steps](../README.md#provision-demonstration-accounts)

## 5. Automatic IDs

Change all six ID columns to `GENERATED BY DEFAULT AS IDENTITY`, then move each counter past the current highest ID. The seed's hard-coded IDs still load, and new rows number themselves.

## 6. Timestamp Defaults

`ShoppingList.created_at` and `PriceRecord.observed_at` default to `CURRENT_TIMESTAMP`. An admin can still enter an explicit observation date.

## 7. Deleting Lists

- `ShoppingListItem.list_id` gets `ON DELETE CASCADE`, so deleting a list removes its items.
- Product and store corrections retain their IDs and existing references. Price records are append-only.
- Migration `04` restricts roles to `'customer'` and `'admin'`.

## 8. Error and Success Responses

Errors include `{ "error": "message" }`. A CSRF rejection also includes `"code": "CSRF_INVALID"`.

### Status Codes

| Code | Meaning |
| --- | --- |
| `400` | Bad input, including malformed JSON |
| `401` | Not logged in, or wrong email or password |
| `403` | Wrong role or rejected CSRF token. The CSRF error includes a code. |
| `404` | Not found. Also used for someone else's list, so the app doesn't reveal that it exists. |
| `409` | Duplicate |
| `500` | Unexpected error |

### Success Responses

| Code | Meaning |
| --- | --- |
| `200` | With data |
| `201` | With the newly created item |
| `204` | For delete and logout |

The browser shows the server's `"error"` text. Success messages are written in the browser.

## 9. Applying and Documenting Schema Changes

- Preserve historical scripts `01` through `08`. Apply each migration once.
- [Migration `05`](../database/05_authentication_schema.sql) creates the PostgreSQL session table, indexes expiry for pruning, and adds the initial lowercase email check.
- [Migration `07`](../database/07_authentication_hardening.sql) enforces the API's lowercase ASCII email format at the database, retaining the unique constraint. It converts session deadlines to absolute instants using the existing offset-bearing cookie deadline. Expired sessions and rows without a valid absolute deadline are removed. Existing account IDs and domain relationships are preserved.
- [Migration `08`](../database/08_store_address_uniqueness.sql) adds the unique index `store_address_unique` on a store's retailer, street, city, state, and ZIP code, ignoring case and surrounding spaces. It changes no rows; if duplicates already exist, it stops and names them.
- A fresh setup runs `01`, `02`, `04`, and `05`, provisions the demo accounts with `06`, then applies `07` and `08`. Back up existing databases and apply pending migrations in order.
- The final `pg_dump` backup must contain the required schema and demonstration data. The [setup guide](../README.md#apply-migration-08-to-an-existing-database) gives the procedure for applying migration `08` to a database that already has `07`.

## 10. Browser authentication

`AuthProvider` owns the public user, initialization status, and single in-flight authentication action. At startup it calls `GET /api/auth/me` through the same-origin API client. A `401` confirms that the browser is signed out. A transport or server failure leaves authentication unavailable and offers a retry. Protected pages wait for that check.

The API client keeps the token in memory. It bootstraps a signed-out browser with `GET /api/auth/csrf` before the first login or registration request. Forms submit the original password whitespace and the browser manages the HttpOnly cookie. A successful login resumes an allowlisted page for the returned role or opens that role's home. Registration opens the customer home on successful sign-in, or opens login with an account-created message if sign-in is required. Confirmed logout returns to Products. The provider checks `/api/auth/me` after an uncertain sign-in or sign-out request.

The protected API wrapper bypasses the browser cache and discards responses from an earlier account or role. A protected `401` ends the active local session and shows an expiry notice. `CSRF_INVALID` triggers a session check to refresh user and token state. The failed request is never replayed automatically. Ordinary authorization `403` responses preserve sign-in. The protected route tree remounts when the account or role changes, and list notices passed through history are scoped to their owner. Tabs sharing the same origin receive a session-change signal, clear obsolete tokens, and check the server again. The signal carries no user or session information.

| Browser route | Access |
| --- | --- |
| `/`, `/products`, `/products/:productId`, `/stores`, `/stores/:storeId`, `/stores/:storeId/products/:productId` | Public |
| `/login`, `/register` | Public entry points. Signed-in users continue to an authorized page. |
| `/customer`, `/lists`, `/lists/:listId`, `/lists/:listId/compare` | Customer |
| `/admin`, `/admin/reports`, `/admin/prices`, `/admin/products`, `/admin/stores` | Administrator |

Frontend route gates guide navigation. Express and PostgreSQL enforce authentication, roles, and list ownership on the actual API requests.

## 11. Administrator price and product management

These routes require a signed-in administrator. The centralized CSRF check applies to mutations. Numeric IDs fit a positive PostgreSQL integer. Price and package size accept decimal strings or plain JSON number literals. The parser uses the original JSON digits, allowing up to eight whole digits and two fractional digits. The API returns prices and package sizes as decimal strings. [JSON parser source text](https://tc39.es/ecma262/multipage/structured-data.html#sec-json.parse)

| Method and route | Request and response |
| --- | --- |
| `POST /api/admin/prices` | Send `product_id`, `store_id`, `price`, and optionally `observed_at`. Returns `201` and the inserted row with `price_record_id`, `product_id`, `store_id`, `user_id`, `price`, and `observed_at`. PostgreSQL generates the ID. The server takes `user_id` from the authenticated user. |
| `GET /api/admin/prices` | Returns `attributed`, `unattributed`, and `products_without_prices` arrays. Observations show product and branch details and the submitter name when available, newest first with higher record ID first at equal times. |
| `POST /api/admin/products` | Send `name`, optional `brand` and `variant`, `package_size`, `unit`, and `category`. Returns `201` and the product row with its generated `product_id`. |
| `PATCH /api/admin/products/:productId` | Send any changed product fields. Omitted fields keep their values. `null` or blank text clears `brand` and `variant`. Returns `200` and the updated row with the same `product_id`. |

Price may be zero. Package size must be positive. Explicit `observed_at` uses `YYYY-MM-DDTHH:MM` with optional seconds and up to six fractional digits. It represents a wall-clock time in the database's configured time zone. PostgreSQL stores it as `TIMESTAMP WITHOUT TIME ZONE`. A time more than five minutes after the current database time is refused with `400`, because comparisons use the latest observation and a future one would hide every later price. Omit the field to use the column default. The API returns the stored wall-clock value without an offset.

Product edits correct catalog data about an existing package. Create a product for a materially different package to preserve the meaning of the old price history and shopping-list references. The browser reloads `GET /api/products` after a product write and refreshes inspection after a price write.

The administrator outlet keeps one pending write per section during in-app navigation. A form reopened during its save disables submission until the request settles. Price, product, and store management retain their result notices, and Home shows the latest unresolved error or the most recent successful save. Account changes and logout clear this state. A response from a previous account cannot update the current account's controls or notices. Form drafts stay local to each page.

The price form uses the unfiltered public `GET /api/stores` response. Each choice uses `store_id` as its value and displays retailer, branch name when present, and address. The [use-case report](use-case-report.md#uc11--administrator-adds-a-price-observation) records the exact SQL and execution cases.

## 12. Stores and retailers

*Added December 6, 2026, for store lookup (UC04) and store management (UC14). Price entry selects its store from `GET /api/stores`.*

`store = { store_id, retailer_id, retailer_name, branch_name, street, city, state, zip_code, latitude, longitude }`. `branch_name`, `latitude`, and `longitude` may be `null`. Coordinates are decimal strings such as `"40.734000"`.

- `GET /api/retailers` (public)
  - `200` — `{ retailers: [{ retailer_id, name, store_count }] }`, sorted by name.
- `GET /api/stores?search&retailer_id&city&state` (public)
  - `200` — `{ stores: [store + priced_products] }`, sorted by retailer name, then store ID. Every filter is optional. `search` matches retailer, branch, street, city, or ZIP code, ignoring case. `city` matches the whole city name, ignoring case. `state` is a two-letter code. `priced_products` counts the products with at least one recorded price at the store.
  - `400` for a repeated filter, a filter over 100 characters, a state that is not two letters, or an invalid retailer ID.
- `GET /api/stores/:storeId` (public)
  - `200` — `{ store, prices: [{ product_id, name, brand, variant, package_size, unit, category, price, observed_at }] }` with the latest observation of each product at that store. `prices` is empty when nothing has been recorded there.
  - `400` for an invalid ID and `404` for an unknown store.
- `GET /api/stores/:storeId/products/:productId` (public)
  - `200` returns `{ store, product, observations, latest, stats: { count, lowest, highest } }`. The product identifies the exact package. Observations contain `price_record_id`, `observed_at`, and the exact decimal `price` string. Observation times use database wall-clock time. Public records omit submitter details.
  - History orders by `observed_at ASC, price_record_id ASC`. The last observation supplies `latest`. A known pair with no observations returns an empty array, a count of zero, and `null` for `latest`, `lowest`, and `highest`.
  - `400` for an invalid store or product ID and `404` for an unknown store or product.
- `POST /api/admin/stores` (administrator) — `{ retailer_id, branch_name, street, city, state, zip_code, latitude, longitude }`
  - `201` — `{ store }`.
- `PATCH /api/admin/stores/:storeId` (administrator) — the same body, with every field sent. Omitted optional fields are cleared.
  - `200` — `{ store }`, or `404` for an unknown store.

Both writes trim text and require an existing retailer, street (1–100 characters), city (1–100), a two-letter state (stored in upper case), and a ZIP code of five digits, optionally followed by `-1234`. A blank branch name is stored as `null`. Latitude (−90 to 90) and longitude (−180 to 180) take up to six decimal places and must be supplied together. For a numeric retailer ID or coordinate, validation checks the original JSON digits before JavaScript rounding can conceal an invalid value. Invalid input or an unknown retailer returns `400`. Another store of the same retailer at the same street, city, state, and ZIP code returns `409`. PostgreSQL enforces uniqueness with migration `08`'s unique index, which ignores case and surrounding spaces and covers simultaneous writes. Stores are never deleted.

Store management reloads `GET /api/stores` after a committed save and keeps unrelated open edit drafts. Only the latest read can update the list or its refresh status. If the latest read fails, the page keeps the last loaded list and shows a refresh warning separately from the save result.

## Authentication implementation order

1. Applied the authentication schema and verified the existing data.
2. Connected the persistent session store and verified that customer registration starts a session compatible with the existing list routes.
3. Completed login, logout, and current-user retrieval. Verified password sign-in for both roles, then removed development sign-in. The former endpoint returns `404` even with the old flag set.
4. Connected the browser forms, account homes, role-specific navigation, and protected routes. Verified the complete workflows against the running application.
5. Added synchronizer tokens, preserved committed registrations after failed automatic sign-in, and applied migration `07`. See the [hardening evaluation](evaluation.md#authentication-hardening-results).
