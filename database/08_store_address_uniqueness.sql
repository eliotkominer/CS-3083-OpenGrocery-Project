-- Part 3 migration 08: one store per retailer and address.
--
-- A retailer may not have two stores at the same street, city, state, and
-- ZIP code. The comparison ignores case and surrounding spaces, matching the
-- way the store routes clean their input. The index lets PostgreSQL enforce
-- the rule even when two requests arrive at once; the API reports a
-- violation as 409.
--
-- Existing rows are never changed. If the database already holds duplicate
-- addresses, the migration stops and lists them so they can be resolved by
-- hand.

BEGIN;

DO $$
DECLARE
  duplicates text;
BEGIN
  SELECT string_agg(format('retailer %s: stores %s', retailer_id, store_ids), '; ')
  INTO duplicates
  FROM (
    SELECT retailer_id, string_agg(store_id::text, ', ' ORDER BY store_id) AS store_ids
    FROM Store
    GROUP BY retailer_id, lower(btrim(street)), lower(btrim(city)),
      upper(btrim(state)), btrim(zip_code)
    HAVING COUNT(*) > 1
  ) AS duplicate_groups;

  IF duplicates IS NOT NULL THEN
    RAISE EXCEPTION 'Resolve duplicate store addresses before applying migration 08: %', duplicates;
  END IF;
END
$$;

CREATE UNIQUE INDEX store_address_unique ON Store (
  retailer_id,
  lower(btrim(street)),
  lower(btrim(city)),
  upper(btrim(state)),
  btrim(zip_code)
);

COMMIT;
