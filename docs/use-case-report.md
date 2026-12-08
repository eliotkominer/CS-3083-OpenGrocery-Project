# Use-case report: features and the SQL they execute

This report lists each implemented use case, how it is reached, the checks it performs, and the SQL it runs. `$1`, `$2`, … are bound parameters; no user input is ever placed in SQL text. Each teammate documents the use cases they own (see [use cases](use-cases.md)).

## Shared behavior

**Sessions and roles.** After sign-in, the PostgreSQL-backed session stores `userId`, `role`, and a CSRF token. Every protected request reloads the user from the database, so a removed account or changed role takes effect immediately. [Shared technical contract](shared-technical-contract.md)

```sql
SELECT user_id, name, email, role
FROM "User"
WHERE user_id = $1;   -- $1 = session userId
```

No session, or a user that no longer exists, returns `401`. A user with the wrong role returns `403`. These checks run on the server in `backend/src/middleware/auth.js`, so a request that bypasses the browser is still refused.

**CSRF protection.** `GET /api/auth/csrf` can create a ten-minute anonymous session using the store SQL in UC05. Express validates the `X-CSRF-Token` header against the current session before executing any mutation, including sign-in and registration. Invalid tokens produce `403` with `CSRF_INVALID`. Protected mutations without an authenticated session return `401`. Role and row-ownership checks still apply.

**Ownership.** Shopping-list queries always include `user_id = <signed-in customer>`. A list that belongs to someone else is answered exactly like a list that does not exist (`404`), so its existence is not revealed.

**Input checks.** List and administrator mutation IDs must be positive integers in PostgreSQL's `INTEGER` range. Store fields are checked as described in UC14. Quantities must be positive with at most two decimal places (matching `DECIMAL(10,2)`). List names are trimmed, must be 1–100 characters, and may not contain NUL characters, which PostgreSQL text cannot store. Invalid input returns `400` with a message.

**Consistent reads.** List detail, list comparison, and price inspection run their queries on one connection inside a `READ ONLY` transaction at `REPEATABLE READ` isolation (`backend/src/db/snapshot.js`). All queries in the transaction see the same snapshot.

**Schema changes used.** Migration `04` supplies automatic IDs, timestamp defaults, and list-item deletion by cascade. Migration `05` provides the session table. Migration `07` enforces the API's canonical email format and stores session expiry as an absolute instant. Migration `08` allows one store per retailer and address. [04](../database/04_part3_schema_changes.sql) · [05](../database/05_authentication_schema.sql) · [07](../database/07_authentication_hardening.sql) · [08](../database/08_store_address_uniqueness.sql)

---

## UC01 · Public product catalog

The **Products** page loads `GET /api/products` without a search term. The route binds an empty string to `$1`, returns every product in ID order, and includes the brand, variant, and package measurements.

```sql
SELECT product_id, name, brand, variant, package_size, unit, category
FROM Product
WHERE $1::text = ''
  OR strpos(lower(name), lower($1)) > 0
  OR strpos(lower(brand), lower($1)) > 0
  OR strpos(lower(category), lower($1)) > 0
ORDER BY product_id;
```

## UC02 · Public product search

The same catalog query binds the trimmed `search` query parameter to `$1`. It matches names, brands, and categories case-insensitively. `strpos` treats quotes, percent signs, and underscores as data. Multiple search values or an embedded NUL return `400`. An unmatched search returns an empty product array. The catalog page sends the typed text to this query. Its category and brand choices then narrow the server's results in the browser.

## UC03 · Public comparison for one product

The catalog links to `/products/:productId`, which requests `GET /api/products/:productId/prices`. An ID that is not a positive PostgreSQL integer returns `400`, as on every other route. The handler binds the requested ID to `$1`.

```sql
WITH ranked_prices AS (
  SELECT product_id, store_id, price_record_id, price, observed_at,
    ROW_NUMBER() OVER (
      PARTITION BY store_id, product_id
      ORDER BY observed_at DESC, price_record_id DESC
    ) AS observation_rank
  FROM PriceRecord
  WHERE product_id = $1
)
SELECT json_build_object(
    'product_id', product.product_id,
    'name', product.name,
    'brand', product.brand,
    'variant', product.variant,
    'package_size', product.package_size::text,
    'unit', product.unit,
    'category', product.category
  ) AS product,
  ranked.price_record_id, retailer.name AS retailer_name,
  store.store_id, store.branch_name, store.street, store.city,
  store.state, store.zip_code, store.latitude, store.longitude,
  ranked.price, to_json(ranked.observed_at) AS observed_at
FROM Product AS product
LEFT JOIN ranked_prices AS ranked
  ON ranked.product_id = product.product_id AND ranked.observation_rank = 1
LEFT JOIN Store AS store ON store.store_id = ranked.store_id
LEFT JOIN Retailer AS retailer ON retailer.retailer_id = store.retailer_id
WHERE product.product_id = $1
ORDER BY ranked.price ASC, store.store_id ASC;
```

The query selects the latest observation for each priced branch and orders the branch results by price and store ID. An existing product with no price records, such as seeded papaya, returns its metadata and an empty price array. An unknown product returns `404`.

## UC04 · Public store lookup

- **Entry point:** `/stores` page → `GET /api/retailers` and `GET /api/stores?search&retailer_id&city&state`; one store at `/stores/:storeId` → `GET /api/stores/:storeId`
- **Access:** public, no sign-in needed
- **Based on:** Q01 (retailers and their stores), Q13 (stores per retailer), and Q18 (stores in Albany, NY), with the city and state bound instead of fixed

The retailer filter lists each retailer with its branch count (Q13):

```sql
SELECT retailer.retailer_id, retailer.name, COUNT(store.store_id)::int AS store_count
FROM Retailer AS retailer
LEFT JOIN Store AS store ON store.retailer_id = retailer.retailer_id
GROUP BY retailer.retailer_id, retailer.name
ORDER BY retailer.name, retailer.retailer_id;
```

The lookup applies only the filters that were given. An empty search and `NULL` filters match every store.

```sql
SELECT store.store_id, store.retailer_id, retailer.name AS retailer_name,
  store.branch_name, store.street, store.city, store.state, store.zip_code,
  store.latitude::text AS latitude, store.longitude::text AS longitude,
  (SELECT COUNT(DISTINCT price.product_id)::int
   FROM PriceRecord AS price
   WHERE price.store_id = store.store_id) AS priced_products
FROM Store AS store
JOIN Retailer AS retailer ON retailer.retailer_id = store.retailer_id
WHERE ($1::text = ''                         -- $1 = search text ('' for none)
    OR strpos(lower(retailer.name), lower($1)) > 0
    OR strpos(lower(coalesce(store.branch_name, '')), lower($1)) > 0
    OR strpos(lower(store.street), lower($1)) > 0
    OR strpos(lower(store.city), lower($1)) > 0
    OR strpos(store.zip_code, $1) > 0)
  AND ($2::text IS NULL OR lower(store.city) = lower($2))   -- $2 = city
  AND ($3::text IS NULL OR store.state = $3)                -- $3 = state, upper case
  AND ($4::int IS NULL OR store.retailer_id = $4)           -- $4 = retailer
ORDER BY retailer.name, store.store_id;
```

`strpos` treats the search text literally, so `%` and `_` are ordinary characters rather than `LIKE` wildcards. The store page ranks each product's observations at that store, as Q04 does for every store, and keeps the latest. The left join still returns the store when nothing has been priced there; the page then says so.

```sql
WITH ranked AS (
  SELECT price_record_id, product_id, price, observed_at,
    ROW_NUMBER() OVER (
      PARTITION BY product_id
      ORDER BY observed_at DESC, price_record_id DESC
    ) AS observation_rank
  FROM PriceRecord
  WHERE store_id = $1                        -- $1 = store
)
SELECT row_to_json(store_row) AS store,
  product.product_id, product.name, product.brand, product.variant,
  product.package_size::text AS package_size, product.unit, product.category,
  ranked.price::text AS price, to_json(ranked.observed_at) AS observed_at
FROM (
  SELECT store.store_id, store.retailer_id, retailer.name AS retailer_name,
    store.branch_name, store.street, store.city, store.state, store.zip_code,
    store.latitude::text AS latitude, store.longitude::text AS longitude
  FROM Store AS store
  JOIN Retailer AS retailer ON retailer.retailer_id = store.retailer_id
  WHERE store.store_id = $1
) AS store_row
LEFT JOIN ranked ON ranked.observation_rank = 1
LEFT JOIN Product AS product ON product.product_id = ranked.product_id
ORDER BY product.category, product.name, product.product_id;
```

No row means the store does not exist (`404`).

| Case | Result |
| --- | --- |
| No filters | Four stores: ALDI 103, Target 102, Walmart 101 and 104 (Q01 order) |
| City `albany`, state `ny` | Stores 101, 102, and 103, matching Q18 |
| Retailer Walmart | Stores 101 and 104; the filter shows "Walmart (2 stores)", matching Q13 |
| Search `BROOK` | Store 104 only |
| No match | "No stores match these filters." |
| State `New York`, retailer `abc`, or a repeated filter | `400`; the page shows the server's message, such as "State must be a two-letter code, such as NY" |
| Retailer list fails to load | The retailer filter is disabled with an explanation; the other filters and results still work |
| `/stores/101` | Walmart, 123 Example Street; 11 products with their latest prices, including bananas at $0.55 rather than the older $0.59 |
| `/stores/999` or `/stores/abc` | `404` "Store not found" or `400` "Invalid store ID" |

These cases are automated in `backend/test/stores.test.js` and `frontend/test/stores-browser.mjs`.

---

## UC05 · Customer registration

The public `POST /api/auth/register` route accepts `{ name, email, password }`. It trims the name, normalizes the email, validates the password, and hashes the original password with bcrypt at cost 12. Bcrypt gives each stored password a generated salt and makes credential guessing more expensive.

```sql
INSERT INTO "User" (name, email, password_hash, role)
VALUES ($1, $2, $3, 'customer')
ON CONFLICT (email) DO NOTHING
RETURNING user_id, name, email, role;
```

The parameters are the cleaned name, canonical email, and bcrypt hash. The unique constraint resolves concurrent requests for the same address. An insert that returns no row produces `409`. Successful automatic sign-in rotates the session and returns `201` with `{ user, csrfToken }`. If the session write fails after the account commit, the API returns `201` with `{ signInRequired: true }` and the account remains available for password login. Another registration for the same email returns `409`.

The session store runs the following parameterized SQL to rotate, save, and retrieve sessions. The expiry arguments are Unix timestamps in seconds. A separate pruning query runs periodically.

```sql
DELETE FROM "session" WHERE sid = $1;

INSERT INTO "session" (sess, expire, sid)
SELECT $1, to_timestamp($2), $3
ON CONFLICT (sid) DO UPDATE SET sess = $1, expire = to_timestamp($2)
RETURNING sid;

SELECT sess FROM "session" WHERE sid = $1 AND expire >= to_timestamp($2);

DELETE FROM "session" WHERE expire < to_timestamp($1);
```

| Case | Verified result |
| --- | --- |
| Valid customer registration | `201` and immediate access to the customer's lists |
| Two concurrent requests with equivalent email addresses | One `201` and one `409` |
| Malformed input, blocked password, or supplied role | `400` with no account or session created |
| Failed automatic sign-in while another browser logs in | The account and independent authenticated session remain valid |

The browser exposes this operation at `/register`. It validates the minimum character and maximum UTF-8 byte lengths, displays any backend error, and opens the customer home using the returned session. If automatic sign-in fails, it opens `/login` with an account-created message. A new customer's list overview starts empty. [Verification results](evaluation.md#authentication-hardening-results)

## UC06 · Account login, current user, and logout

`POST /api/auth/login` accepts an email and password. The API normalizes the email, then runs the parameterized account lookup.

```sql
SELECT user_id, name, email, role, password_hash
FROM "User"
WHERE email = $1;
```

The handler performs one bcrypt cost-12 comparison per well-formed request. Missing accounts or unusable hashes use a fallback hash generated in the backend process. Failed credentials return the same `401`. Success invalidates the prior session, saves a fresh session using the UC05 store SQL, and returns `200` with `{ user, csrfToken }`. The public user fields are `user_id`, `name`, `email`, and `role`.

`GET /api/auth/me` uses the shared session and public-user lookups and restores the current token. Its role reflects the account in PostgreSQL at request time. An anonymous, expired, or deleted-account session returns `401`. For a legacy authenticated session without a token, the [CSRF middleware](../backend/src/middleware/csrf.js) runs this parameterized update. Binding the session key and candidate token leaves the stored deadline untouched. Concurrent reads keep the first token saved.

```sql
UPDATE "session"
SET sess = jsonb_set(sess::jsonb, '{csrfToken}', to_jsonb(COALESCE(sess->>'csrfToken', $2::text)))::json
WHERE sid = $1 AND expire >= CURRENT_TIMESTAMP
RETURNING sess->>'csrfToken' AS token;
```

`POST /api/auth/logout` uses `DELETE FROM "session" WHERE sid = $1` for the current authenticated session. It waits for PostgreSQL to confirm the delete, sets an expired cookie with the same name and path, and returns an empty `204`. A failure to delete returns `500`, and the client can retry. Other sessions for the account stay valid.

In the browser, `/login` submits the same form for both roles. The router opens the corresponding home or resumes a permitted page. On refresh the authentication context checks `/api/auth/me` before mounting protected content. The navigation's **Log out** action returns to the public catalog after a confirmed sign-out. A previously authenticated protected request that returns `401` sends the user to login with an expiry notice.

Provisioning runs the following SQL in one transaction. Each parameter is a bcrypt hash created from a private demo password. The provisioning script rolls back unless all three rows match.

```sql
WITH demo (user_id, name, role, password_hash) AS (
  VALUES
    (301, 'Alex Example', 'customer', $1::text),
    (302, 'Jordan Example', 'customer', $2::text),
    (304, 'Morgan Admin', 'admin', $3::text)
)
UPDATE "User" AS account
SET password_hash = demo.password_hash
FROM demo
WHERE account.user_id = demo.user_id
  AND account.name = demo.name
  AND account.role = demo.role
  AND account.password_hash LIKE 'DEMO#_HASH#_%' ESCAPE '#';
```

## UC07 · Customer views their own lists

- **Entry point:** `/lists` page → `GET /api/lists`
- **Access:** signed-in customer
- **Based on:** Q07 and Q17, restricted to one owner

```sql
SELECT sl.list_id, sl.name, to_json(sl.created_at) AS created_at,
  COUNT(item.product_id)::int AS distinct_products,
  COALESCE(SUM(item.quantity), 0)::text AS total_quantity
FROM ShoppingList AS sl
LEFT JOIN ShoppingListItem AS item ON item.list_id = sl.list_id
WHERE sl.user_id = $1                       -- $1 = signed-in customer
GROUP BY sl.list_id, sl.name, sl.created_at
ORDER BY sl.created_at DESC, sl.list_id DESC;
```

The left join keeps empty lists, which show 0 products. Newest lists come first.

**Viewing one list** (`/lists/:listId` → `GET /api/lists/:listId`) runs two reads in one snapshot. The first confirms ownership; if it returns no row the response is `404`.

```sql
SELECT list_id, name, to_json(created_at) AS created_at
FROM ShoppingList
WHERE list_id = $1 AND user_id = $2;        -- $1 = list, $2 = signed-in customer

SELECT product.product_id, product.name, product.brand, product.variant,
  product.package_size::text AS package_size, product.unit,
  product.category, item.quantity::text AS quantity
FROM ShoppingListItem AS item
JOIN Product AS product ON product.product_id = item.product_id
WHERE item.list_id = $1
ORDER BY product.name, product.product_id;
```

| Case | Result |
| --- | --- |
| Alex (301) opens `/lists` | Sees only "Weekly Groceries" (list 401) |
| Alex opens Jordan's list 402 | `404` "Shopping list not found" |
| Signed out | `401` "Please log in to continue" |
| Administrator | `403` |
| `/lists/abc` or `/lists/0` | `400` "Invalid list ID" |

## UC08 · Customer creates, renames, and deletes a list

- **Entry points:** create form on `/lists`; "Rename list" and "Delete list" on `/lists/:listId`
- **Access:** signed-in customer; rename and delete only on their own list

**Create** (`POST /api/lists`, body `{ name }`). The ID and `created_at` come from the database defaults.

```sql
INSERT INTO ShoppingList (user_id, name)
VALUES ($1, $2)                             -- $1 = signed-in customer, $2 = trimmed name
RETURNING list_id, name, to_json(created_at) AS created_at,
  0 AS distinct_products, '0' AS total_quantity;
```

**Rename** (`PATCH /api/lists/:listId`, body `{ name }`). No returned row means the list does not exist or is not the customer's: `404`.

```sql
UPDATE ShoppingList
SET name = $3
WHERE list_id = $1 AND user_id = $2
RETURNING list_id, name, to_json(created_at) AS created_at;
```

**Delete** (`DELETE /api/lists/:listId`). The list's items are removed by `ON DELETE CASCADE`. A row count of 0 returns `404`; otherwise `204`. The browser asks for confirmation first.

```sql
DELETE FROM ShoppingList
WHERE list_id = $1 AND user_id = $2;
```

| Case | Result |
| --- | --- |
| Create "Party Snacks" | `201`, new list with the next ID and the current time |
| Blank name, missing name, 101 characters, or a NUL character | `400` "List name is required and must be at most 100 characters" |
| Malformed JSON body | `400` "Malformed JSON body" |
| Jordan renames or deletes Alex's list | `404`, list unchanged |
| Delete a list with items | `204`; its items are gone too |

If a list action fails, the list page shows the error, and customer Home shows it as the last failed action until a later list action succeeds. It is not shown to a different account.

## UC09 · Customer adds, updates, and removes list items

- **Entry point:** `/lists/:listId` — "Add a product" form, quantity field with "Save", and "Remove" on each row
- **Access:** signed-in customer, on their own list only. Ownership is checked inside the same statement that changes the item.

**Add** (`POST /api/lists/:listId/items`, body `{ product_id, quantity }`). The insert only happens if the list belongs to the customer.

```sql
WITH inserted AS (
  INSERT INTO ShoppingListItem (list_id, product_id, quantity)
  SELECT list_id, $3, $4                    -- $3 = product, $4 = quantity
  FROM ShoppingList
  WHERE list_id = $1 AND user_id = $2
  RETURNING list_id, product_id, quantity
)
SELECT product.product_id, product.name, product.brand, product.variant,
  product.package_size::text AS package_size, product.unit, product.category,
  item.quantity::text AS quantity
FROM inserted AS item
JOIN Product AS product ON product.product_id = item.product_id;
```

- No row returned: the list is not the customer's → `404`.
- Primary-key violation (product already on the list) → `409` "That product is already on this list. Change its quantity instead."
- Foreign-key violation (no such product) → `404` "Product not found".

**Update quantity** (`PATCH /api/lists/:listId/items/:productId`, body `{ quantity }`):

```sql
WITH updated AS (
  UPDATE ShoppingListItem AS item
  SET quantity = $4
  FROM ShoppingList AS sl
  WHERE item.list_id = $1 AND item.product_id = $3
    AND sl.list_id = item.list_id AND sl.user_id = $2
  RETURNING item.list_id, item.product_id, item.quantity
)
SELECT ... FROM updated AS item JOIN Product AS product ON product.product_id = item.product_id;
-- same columns as the add query
```

**Remove** (`DELETE /api/lists/:listId/items/:productId`):

```sql
DELETE FROM ShoppingListItem AS item
USING ShoppingList AS sl
WHERE item.list_id = $1 AND item.product_id = $3
  AND sl.list_id = item.list_id AND sl.user_id = $2;
```

For update and remove, no affected row returns `404` "That product is not on this list".

| Case | Result |
| --- | --- |
| Add Whole Milk × 1.5 | `201`, quantity stored as 1.50 |
| Add Whole Milk again | `409` |
| Add product 9999 | `404` "Product not found" |
| Quantity 0, −1, or 1.234 | `400` "Quantity must be a positive number with at most two decimal places" |
| Jordan adds to Alex's list | `404`, nothing inserted |
| Change Whole Milk to 3 | `200`, quantity 3.00 |
| Remove Bananas twice | `204`, then `404` |

## UC10 · Customer compares a list's total across stores

- **Entry point:** "Compare store totals" on `/lists/:listId` → `/lists/:listId/compare` → `GET /api/lists/:listId/compare`
- **Access:** signed-in customer, own list only (ownership read as in UC07, `404` otherwise). The ownership read, the comparison, and the item count run in one snapshot.
- **Based on:** Q04 (latest price per store and product) and Q09 (whole-list totals), generalized to any list and extended to report coverage

```sql
WITH list_items AS (
  SELECT item.product_id, item.quantity, product.name, product.variant
  FROM ShoppingListItem AS item
  JOIN Product AS product ON product.product_id = item.product_id
  WHERE item.list_id = $1
), ranked_prices AS (
  SELECT store_id, product_id, price,
    ROW_NUMBER() OVER (
      PARTITION BY store_id, product_id
      ORDER BY observed_at DESC, price_record_id DESC
    ) AS observation_rank
  FROM PriceRecord
  WHERE product_id IN (SELECT product_id FROM list_items)
), latest_prices AS (
  SELECT store_id, product_id, price
  FROM ranked_prices
  WHERE observation_rank = 1
), store_coverage AS (
  SELECT store.store_id, retailer.name AS retailer_name,
    store.branch_name, store.street, store.city, store.state, store.zip_code,
    COUNT(latest.price)::int AS priced_items,
    COUNT(*)::int AS item_count,
    SUM(list_items.quantity * latest.price) AS priced_total,
    COALESCE(
      json_agg(json_build_object('product_id', list_items.product_id,
                                 'name', list_items.name,
                                 'variant', list_items.variant)
               ORDER BY list_items.name, list_items.product_id)
        FILTER (WHERE latest.price IS NULL),
      '[]'
    ) AS missing_items
  FROM Store AS store
  JOIN Retailer AS retailer ON retailer.retailer_id = store.retailer_id
  CROSS JOIN list_items
  LEFT JOIN latest_prices AS latest
    ON latest.store_id = store.store_id AND latest.product_id = list_items.product_id
  GROUP BY store.store_id, retailer.name
)
SELECT store_id, retailer_name, branch_name, street, city, state, zip_code,
  priced_items,
  priced_items = item_count AS complete,
  CASE WHEN priced_items = item_count THEN ROUND(priced_total, 2)::text END AS total,
  missing_items
FROM store_coverage
ORDER BY complete DESC,
  CASE WHEN priced_items = item_count THEN priced_total END ASC,
  priced_items DESC, store_id ASC;

SELECT COUNT(*)::int AS item_count FROM ShoppingListItem WHERE list_id = $1;
```

Every store is paired with every list item, then matched to that store's latest price for the item. A missing price stays unknown (NULL), never zero. A store is **complete** only when it has a price for every item; only complete stores get a total, rounded to cents. Incomplete stores are listed separately with the items they have no price for, including each item's variant so different packages stay distinguishable. The page names the cheapest complete store, or all of them if there is a tie, and shows its own message for an empty list or when no store is complete.

| Case | Result |
| --- | --- |
| List 401 (Alex) | ALDI 103 $11.25 (cheapest), Walmart 101 $12.67, Target 102 $13.25, Walmart 104 $14.55 — matches Q09 |
| List 402 (Jordan) | Walmart 101 $8.03, Walmart 104 $8.77; Target 102 and ALDI 103 listed as missing "Whole Milk (Whole)" |
| Empty list | `item_count` 0, no stores; page says the list has no items |
| Another customer's list | `404` |

## UC11 · Administrator adds a price observation

A signed-in administrator opens **Prices** (`/admin/prices`) and selects a product and a branch. The form sends `product_id`, `store_id`, `price`, and optionally `observed_at` to `POST /api/admin/prices` with the session's CSRF token. Price accepts zero through `99999999.99` with at most two fractional digits. The administrator ID comes from the role-checked user loaded by the server.

The form and the UC13 product list reuse the [UC01 catalog query](#uc01--public-product-catalog) with an empty search parameter.

The branch selector calls the public `GET /api/stores` endpoint with no filters. It uses the store ID as the submitted value and the retailer, branch name when present, and address as the label. The request executes [UC04's store-list query](#uc04--public-store-lookup) with an empty search string and null retailer, city, and state parameters.

The insert binds `$1` to the product ID, `$2` to the store ID, `$3` to the authenticated user ID, and `$4` to the validated price as decimal text. When the observation date is omitted, the insert uses `DEFAULT` for `observed_at` and binds four values:

```sql
INSERT INTO PriceRecord (product_id, store_id, user_id, price, observed_at)
VALUES ($1, $2, $3, $4, DEFAULT)
RETURNING price_record_id, product_id, store_id, user_id, price,
  to_json(observed_at) AS observed_at;
```

With an explicit date, `$5` is its offset-free timestamp. The same statement inserts nothing when that time is more than five minutes after the database's current time, and the API then returns `400`. Comparisons use each store's latest observation, so a mistyped future year would otherwise hide every later price.

```sql
INSERT INTO PriceRecord (product_id, store_id, user_id, price, observed_at)
SELECT $1, $2, $3, $4, $5::timestamp
WHERE $5::timestamp <= LOCALTIMESTAMP + INTERVAL '5 minutes'
RETURNING price_record_id, product_id, store_id, user_id, price,
  to_json(observed_at) AS observed_at;
```

PostgreSQL generates the key and checks the product and store foreign keys as part of the insert. Its `CURRENT_TIMESTAMP` column default records the database's current local time when the field is omitted. An explicit timestamp uses `YYYY-MM-DDTHH:MM` with optional seconds and up to six fractional digits. `to_json` returns the stored wall-clock value without applying a JavaScript time-zone conversion. Each submission adds a new historical row. Public comparison still orders a store's observations by `observed_at DESC, price_record_id DESC` and uses the first row.

| Executed case | Result |
| --- | --- |
| Morgan records a zero price with the observation time omitted | `201`, a generated record ID, `0.00`, Morgan's attribution, and a time within the database's request window |
| Explicit time with microseconds, then an older time and a tied time | All three observations remain inspectable. The older one leaves the current public price in place. At equal times the greater record ID wins. |
| Observation time an hour ahead, or `9999-12-31T23:59` | `400` "Observation time cannot be in the future"; no row is inserted |
| Negative, overflow, excess precision, invalid date, malformed JSON, or invalid ID | `400`. The API rejected numeric literals whose extra digits would disappear during ordinary JSON number conversion. |
| Product or branch ID no longer exists | `404` with the corresponding missing reference. Chromium showed a missing store error on the form and on the administrator home. |
| Signed out, customer role, missing or wrong CSRF token | `401` for anonymous access and `403` for the role and token checks. A supplied submitter or record ID has no effect. |

## UC12 · Administrator inspects price data

**Prices** (`/admin/prices`) calls `GET /api/admin/prices` on entry and after each successful price submission. The route requires a signed-in administrator. Q10 and Q11 share the observation read below. It takes no parameters and returns every observation in decreasing timestamp and record ID order.

```sql
SELECT pr.price_record_id, pr.product_id, product.name AS product_name,
  product.brand, product.variant, product.package_size, product.unit,
  store.store_id, retailer.name AS retailer_name, store.branch_name,
  store.street, store.city, store.state, store.zip_code,
  pr.price, to_json(pr.observed_at) AS observed_at, u.name AS submitted_by
FROM PriceRecord AS pr
JOIN Product AS product ON product.product_id = pr.product_id
JOIN Store AS store ON store.store_id = pr.store_id
JOIN Retailer AS retailer ON retailer.retailer_id = store.retailer_id
LEFT JOIN "User" AS u ON u.user_id = pr.user_id
ORDER BY pr.observed_at DESC, pr.price_record_id DESC;
```

The left join retains rows with `PriceRecord.user_id IS NULL`. A matching user's `name` is required by the schema, so `submitted_by IS NULL` identifies an unattributed observation. The application puts those rows in a separate array and retains historical customer attribution in the attributed array. The only account field in the inspection response is the submitter's name.

Q12 uses an anti-join through `NOT EXISTS` to find products with zero observations across all stores. It takes no parameters and runs against the same read-only snapshot as the observation read. A product with any recorded observation is excluded, even if several branches lack prices for it.

```sql
SELECT product.product_id, product.name, product.brand, product.variant,
  product.package_size, product.unit, product.category
FROM Product AS product
WHERE NOT EXISTS (
  SELECT 1 FROM PriceRecord AS pr WHERE pr.product_id = product.product_id
)
ORDER BY product.product_id;
```

| Executed case | Result |
| --- | --- |
| Seeded observations with customers and `NULL` submitters | Alex and Jordan's names appear on their historical rows. Unknown submitters appear under Unattributed observations. |
| Product without any record receives its first price | It leaves the unpriced array immediately and the new row appears in Attributed observations. Whole Milk remains excluded from the unpriced array despite gaps at individual branches. |
| Queries have no qualifying rows | Empty arrays for the applicable sections. |
| Signed out or customer | `401` or `403` respectively. |

## UC13 · Administrator adds and edits products

A signed-in administrator opens **Manage products** (`/admin/products`). The form requires name, package size, unit, and category. Brand and variant are optional. Text is trimmed and checked against the schema lengths. Unit allows 20 characters, and the other text fields allow 100. Package size must be positive and fit `DECIMAL(10,2)`. Both mutations require the session's CSRF token.

`POST /api/admin/products` binds the six form fields in the order below. The identity column supplies the key, and `RETURNING` gives the browser the stored product. Optional blank or omitted fields are saved as SQL `NULL`.

```sql
INSERT INTO Product (name, brand, variant, package_size, unit, category)
VALUES ($1, $2, $3, $4, $5, $6)
RETURNING product_id, name, brand, variant, package_size, unit, category;
```

The Edit button populates the form from the existing product. `PATCH /api/admin/products/:productId` binds `$1` to the URL's product ID and `$2` through `$7` to name, brand, variant, package size, unit, and category in that order. Omitted fields bind as `NULL`. `$8` and `$9` indicate whether brand and variant were supplied, so a caller can explicitly clear either optional field.

```sql
UPDATE Product
SET name = COALESCE($2, name),
  brand = CASE WHEN $8 THEN $3 ELSE brand END,
  variant = CASE WHEN $9 THEN $4 ELSE variant END,
  package_size = COALESCE($5, package_size),
  unit = COALESCE($6, unit),
  category = COALESCE($7, category)
WHERE product_id = $1
RETURNING product_id, name, brand, variant, package_size, unit, category;
```

The update keeps the original product ID. Prices and shopping lists still point to that package and display its corrected metadata. A materially different package needs a new product row. After either successful write, the page reloads the full catalog query described in UC01 and shows feedback. The public catalog and comparison use the same product data.

| Executed case | Result |
| --- | --- |
| Add a valid package with brand and variant omitted | `201` with a generated ID and both optional fields `NULL`. The full list and public catalog show the product. |
| Correct the name and add or clear optional fields | `200` with the same ID. Existing price and shopping-list references remain intact. Chromium confirmed that the updated product still opens at its original public URL. |
| Missing or overlength field, malformed ID, invalid size, or a body that is not a JSON object | `400`. Names containing apostrophes and markup characters are handled as literal text. |
| Unknown product ID, signed out, customer, or invalid CSRF token | `404` for the missing row, `401` signed out, and `403` for the role or token check. |

The [UC11–UC13 evaluation](evaluation.md#administrator-price-and-product-management-results) records the commands, test counts, and browser coverage.

## UC14 · Administrator adds and edits stores

- **Entry point:** `/admin/stores` page → `POST /api/admin/stores` and `PATCH /api/admin/stores/:storeId`. The page lists every store with `GET /api/stores` and offers retailers from `GET /api/retailers` (UC04).
- **Access:** signed-in administrator only (`403` for customers, `401` signed out, `403` `CSRF_INVALID` without the session's token)
- **Input:** retailer, optional branch name, street, city, two-letter state, ZIP code (`12345` or `12345-6789`), and optional latitude and longitude given together. Validation trims text, rejects malformed Unicode, and checks original JSON digits before numeric rounding. The state is stored in upper case and a blank branch name is stored as `NULL`.

Each add or edit is one statement, so it needs no explicit transaction. The `WITH` clause writes the row and the outer `SELECT` returns it with its retailer name. Adding lets the identity column from migration `04` choose the next ID:

```sql
WITH saved AS (
  INSERT INTO Store (retailer_id, branch_name, street, city, state, zip_code, latitude, longitude)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
  RETURNING *
)
SELECT store.store_id, store.retailer_id, retailer.name AS retailer_name,
  store.branch_name, store.street, store.city, store.state, store.zip_code,
  store.latitude::text AS latitude, store.longitude::text AS longitude
FROM saved AS store
JOIN Retailer AS retailer ON retailer.retailer_id = store.retailer_id;
```

Editing replaces every editable field. No returned row means the store does not exist (`404`):

```sql
WITH saved AS (
  UPDATE Store
  SET retailer_id = $1, branch_name = $2, street = $3, city = $4,
    state = $5, zip_code = $6, latitude = $7, longitude = $8
  WHERE store_id = $9                       -- $9 = store being edited
  RETURNING *
)
SELECT store.store_id, store.retailer_id, retailer.name AS retailer_name,
  store.branch_name, store.street, store.city, store.state, store.zip_code,
  store.latitude::text AS latitude, store.longitude::text AS longitude
FROM saved AS store
JOIN Retailer AS retailer ON retailer.retailer_id = store.retailer_id;
```

PostgreSQL checks the remaining rules. The foreign key to `Retailer` rejects an unknown retailer (`23503` → `400` "Choose an existing retailer"). [Migration `08`](../database/08_store_address_uniqueness.sql) adds a unique index, so a second store of the same retailer at the same address is rejected (`23505` on `store_address_unique` → `409`), even when two requests arrive at once:

```sql
CREATE UNIQUE INDEX store_address_unique ON Store (
  retailer_id, lower(btrim(street)), lower(btrim(city)), upper(btrim(state)), btrim(zip_code)
);
```

Before creating the index, the migration checks for duplicates using the same grouping. Existing duplicates make it stop with the affected store IDs and leave the data unchanged. Edits keep the store ID and its price references. Each committed save triggers a full store-list refresh. Several edit forms can be open at once. Saving closes only the edited form after success and preserves unrelated drafts. In-app navigation preserves the pending write and its outcome for the same administrator. A failed refresh leaves the last list visible and displays a warning separately from the write result.

| Case | Result |
| --- | --- |
| Add Target "  Union Square  ", 40 E 14th St, New York, `ny`, 10003, with coordinates | `201`; a new ID after the seed's, branch `Union Square`, state `NY`, latitude `40.734000` |
| Same retailer and address in different case, with extra spaces | `409` "This retailer already has a store at that address" |
| Five identical adds at the same moment | One `201`, four `409` |
| Edit: blank branch, ZIP `10003-1234`, coordinates cleared | `200`; branch and coordinates `null` |
| Edit to the address of another branch of that retailer | `409` |
| State `New York`, ZIP `1001`, only a latitude, latitude 91, seven decimal places, blank street, NUL character, 101-character city, missing retailer | `400` with a message for each |
| Retailer 99 | `400` "Choose an existing retailer" |
| Unknown store `/999`, or `/abc` | `404` "Store not found", or `400` "Invalid store ID" |
| Customer, signed out, or no CSRF token | `403`, `401`, `403` `CSRF_INVALID`; nothing changes |
| Direct SQL insert of a duplicate address | Rejected by `store_address_unique` |

The cases above are automated in `backend/test/stores.test.js` and `frontend/test/stores-browser.mjs`.

## UC15 · Administrator views reports and statistics

- **Entry point:** `/admin/reports` → `GET /api/admin/reports`, optionally `?from=YYYY-MM-DD&to=YYYY-MM-DD`
- **Access:** signed-in administrator only (`403` for customers, `401` signed out)
- **Based on:** Q13, Q14, and Q16, plus monthly price-observation activity

The five reads run in parallel.

**Totals:**

```sql
SELECT
  (SELECT COUNT(*) FROM Retailer)::int AS retailers,
  (SELECT COUNT(*) FROM Store)::int AS stores,
  (SELECT COUNT(*) FROM Product)::int AS products,
  (SELECT COUNT(*) FROM "User" WHERE role = 'customer')::int AS customers,
  (SELECT COUNT(*) FROM ShoppingList)::int AS shopping_lists,
  (SELECT COUNT(*) FROM PriceRecord)::int AS price_records;
```

**Stores per retailer** (Q13, bar chart):

```sql
SELECT retailer.retailer_id, retailer.name AS retailer_name,
  COUNT(store.store_id)::int AS store_count
FROM Retailer AS retailer
LEFT JOIN Store AS store ON store.retailer_id = retailer.retailer_id
GROUP BY retailer.retailer_id, retailer.name
ORDER BY store_count DESC, retailer.name;
```

**Products per category** (Q16, bar chart):

```sql
SELECT category, COUNT(*)::int AS product_count
FROM Product
GROUP BY category
ORDER BY product_count DESC, category;
```

**Current prices across stores** (Q14 extended with lowest and highest, table). The left join keeps products with no recorded price, such as Papaya. Each row shows the product's brand and variant.

```sql
WITH ranked_prices AS (
  SELECT store_id, product_id, price,
    ROW_NUMBER() OVER (
      PARTITION BY store_id, product_id
      ORDER BY observed_at DESC, price_record_id DESC
    ) AS observation_rank
  FROM PriceRecord
)
SELECT product.product_id, product.name, product.brand, product.variant,
  product.package_size::text AS package_size, product.unit,
  COUNT(ranked.price)::int AS stores_with_price,
  ROUND(AVG(ranked.price), 2)::text AS average_price,
  MIN(ranked.price)::text AS lowest_price,
  MAX(ranked.price)::text AS highest_price
FROM Product AS product
LEFT JOIN ranked_prices AS ranked
  ON ranked.product_id = product.product_id AND ranked.observation_rank = 1
GROUP BY product.product_id
ORDER BY product.name, product.product_id;
```

**Price observations per month** (bar chart, filtered by the optional date range; `to` is inclusive):

```sql
SELECT to_char(date_trunc('month', observed_at), 'YYYY-MM') AS month,
  COUNT(*)::int AS observation_count
FROM PriceRecord
WHERE ($1::date IS NULL OR observed_at >= $1::date)
  AND ($2::date IS NULL OR observed_at < $2::date + 1)
GROUP BY 1
ORDER BY 1;
```

| Case | Result |
| --- | --- |
| Seed data, all dates | 3 retailers, 4 stores, 12 products, 3 customers, 3 lists, 37 observations; November 2026: 37 |
| Stores per retailer | Walmart 2, ALDI 1, Target 1 — matches Q13 |
| Products per category | Produce 4, Dairy 3, Pantry 2, Bakery 1, Beverages 1, Meat 1 — matches Q16 |
| From 2026-12-01 | No observations in range; chart says so |
| From 2026-02-30, or from after to | `400` with an explanation |
| Customer opens the page | `403` "Reports are available to administrator accounts only." |

## Stretch goal · Price history for a product at one branch

A store's detail page and each product comparison link to `/stores/:storeId/products/:productId`, which requests the public `GET /api/stores/:storeId/products/:productId`. Malformed IDs return `400`. The handler binds the store ID to `$1` and the product ID to `$2`. One statement reads the branch, the package, every observation in time order, the latest observation, and the count, lowest and highest price from the same snapshot. A missing store or product returns `404`.

```sql
WITH observations AS (
  SELECT price_record_id, observed_at, price,
    json_build_object('price_record_id', price_record_id, 'observed_at', observed_at, 'price', price::text) AS entry
  FROM PriceRecord
  WHERE store_id = $1 AND product_id = $2
)
SELECT
  (SELECT row_to_json(branch)
    FROM (SELECT store.store_id, store.retailer_id, retailer.name AS retailer_name,
            store.branch_name, store.street, store.city, store.state, store.zip_code,
            store.latitude::text AS latitude, store.longitude::text AS longitude
          FROM Store AS store
          JOIN Retailer AS retailer ON retailer.retailer_id = store.retailer_id
          WHERE store.store_id = $1) AS branch) AS store,
  (SELECT row_to_json(package)
    FROM (SELECT product_id, name, brand, variant, package_size::text AS package_size, unit, category
          FROM Product WHERE product_id = $2) AS package) AS product,
  COALESCE(json_agg(entry ORDER BY observed_at ASC, price_record_id ASC), '[]'::json) AS observations,
  (SELECT entry FROM observations ORDER BY observed_at DESC, price_record_id DESC LIMIT 1) AS latest,
  json_build_object('count', count(*)::int, 'lowest', min(price)::text, 'highest', max(price)::text) AS stats
FROM observations;
```

The latest observation uses the same `observed_at DESC, price_record_id DESC` order as every other comparison. A branch with no observations of the package returns an empty history and a count of zero.

| Executed case | Result |
| --- | --- |
| Walmart (101), Bananas (202) | Two observations in time order; latest $0.55; lowest $0.55, highest $0.59 |
| A branch with one observation, or two at the same time and price | The chart shows a single point; no invalid chart values |
| A branch with no observations of the package | "No recorded prices for this package at this store." |
| Unknown store or product; store ID `abc` | `404` "Store not found" or "Product not found"; `400` "Invalid store ID" |

