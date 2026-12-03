# Use-case report: features and the SQL they execute

This report lists each implemented use case, how it is reached, the checks it performs, and the SQL it runs. `$1`, `$2`, … are bound parameters; no user input is ever placed in SQL text. Each teammate documents the use cases they own (see [use cases](use-cases.md)).

## Shared behavior

**Sessions and roles.** After login, the session stores `userId` and `role` ([shared technical contract](shared-technical-contract.md)). Every protected request reloads the user from the database before doing anything else, so a removed account or changed role takes effect immediately:

```sql
SELECT user_id, name, email, role
FROM "User"
WHERE user_id = $1;   -- $1 = session userId
```

No session, or a user that no longer exists, returns `401`. A user with the wrong role returns `403`. These checks run on the server in `backend/src/middleware/auth.js`, so a request that bypasses the browser is still refused.

**Ownership.** Shopping-list queries always include `user_id = <signed-in customer>`. A list that belongs to someone else is answered exactly like a list that does not exist (`404`), so its existence is not revealed.

**Input checks.** IDs must be positive whole numbers. Quantities must be positive with at most two decimal places (matching `DECIMAL(10,2)`). List names are trimmed, must be 1–100 characters, and may not contain NUL characters, which PostgreSQL text cannot store. Invalid input returns `400` with a message.

**Consistent reads.** When a page needs more than one query (list detail and list comparison), the queries run on one connection inside a `READ ONLY` transaction at `REPEATABLE READ` isolation (`backend/src/db/snapshot.js`). They all see the same snapshot, so a list changed at the same moment cannot make the item count disagree with the totals.

**Schema changes used.** `database/04_part3_schema_changes.sql` gives new rows automatic IDs and creation times, and deletes a list's items when the list is deleted.

---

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
