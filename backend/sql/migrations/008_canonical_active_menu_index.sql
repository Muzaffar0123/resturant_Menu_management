DROP INDEX IF EXISTS menus_one_active_per_restaurant_idx;

CREATE UNIQUE INDEX menus_one_active_per_restaurant_idx
  ON menus (restaurant_id)
  WHERE status = 'active';
