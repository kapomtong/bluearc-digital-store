-- Keep the schema private until BlueArc has authenticated server-side runtime workflows.
REVOKE ALL ON SCHEMA bluearc FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL TABLES IN SCHEMA bluearc FROM PUBLIC, anon, authenticated;

-- Cover the remaining product reference foreign key for efficient joins/deletes.
CREATE INDEX IF NOT EXISTS order_items_product_idx ON bluearc.order_items (product_id);
