-- BlueArc foundation: isolated namespace; does not modify the existing public schema.
-- Client writes are intentionally disabled until authenticated server-side workflows exist.

CREATE SCHEMA IF NOT EXISTS bluearc;
REVOKE ALL ON SCHEMA bluearc FROM PUBLIC;
GRANT USAGE ON SCHEMA bluearc TO anon, authenticated;

CREATE TABLE IF NOT EXISTS bluearc.product_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name_th text NOT NULL,
  description text,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT product_categories_slug_nonempty CHECK (length(trim(slug)) > 0),
  CONSTRAINT product_categories_name_nonempty CHECK (length(trim(name_th)) > 0)
);

CREATE TABLE IF NOT EXISTS bluearc.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid REFERENCES bluearc.product_categories(id) ON DELETE SET NULL,
  sku text NOT NULL UNIQUE,
  name_th text NOT NULL,
  description text,
  product_type text NOT NULL CHECK (product_type IN ('digital', 'game_topup', 'wallet', 'angpao', 'mini_game')),
  price numeric(12,2) NOT NULL CHECK (price >= 0),
  compare_at_price numeric(12,2) CHECK (compare_at_price IS NULL OR compare_at_price >= price),
  image_url text,
  stock_mode text NOT NULL DEFAULT 'unlimited' CHECK (stock_mode IN ('unlimited', 'tracked')),
  stock_quantity integer CHECK (stock_quantity IS NULL OR stock_quantity >= 0),
  is_featured boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT products_sku_nonempty CHECK (length(trim(sku)) > 0),
  CONSTRAINT products_name_nonempty CHECK (length(trim(name_th)) > 0),
  CONSTRAINT products_stock_consistent CHECK (stock_mode <> 'tracked' OR stock_quantity IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS bluearc.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text NOT NULL UNIQUE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'processing', 'completed', 'failed', 'cancelled', 'refunded')),
  subtotal numeric(12,2) NOT NULL CHECK (subtotal >= 0),
  discount numeric(12,2) NOT NULL DEFAULT 0 CHECK (discount >= 0),
  total numeric(12,2) NOT NULL CHECK (total >= 0),
  currency char(3) NOT NULL DEFAULT 'THB' CHECK (currency = 'THB'),
  payment_method text,
  payment_reference text,
  customer_metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(customer_metadata) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT orders_total_consistent CHECK (total = subtotal - discount),
  CONSTRAINT orders_number_nonempty CHECK (length(trim(order_number)) > 0)
);

CREATE TABLE IF NOT EXISTS bluearc.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES bluearc.orders(id) ON DELETE CASCADE,
  product_id uuid REFERENCES bluearc.products(id) ON DELETE SET NULL,
  product_name_snapshot text NOT NULL,
  sku_snapshot text NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price numeric(12,2) NOT NULL CHECK (unit_price >= 0),
  line_total numeric(12,2) NOT NULL CHECK (line_total = unit_price * quantity),
  item_metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(item_metadata) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS bluearc.wallet_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  direction text NOT NULL CHECK (direction IN ('credit', 'debit')),
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  reference_type text NOT NULL,
  reference_id text NOT NULL,
  idempotency_key text NOT NULL UNIQUE,
  description text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT wallet_ledger_reference_nonempty CHECK (length(trim(reference_type)) > 0 AND length(trim(reference_id)) > 0),
  CONSTRAINT wallet_ledger_idempotency_nonempty CHECK (length(trim(idempotency_key)) > 0)
);

CREATE INDEX IF NOT EXISTS products_active_sort_idx ON bluearc.products (is_active, sort_order, created_at DESC);
CREATE INDEX IF NOT EXISTS products_category_idx ON bluearc.products (category_id);
CREATE INDEX IF NOT EXISTS orders_user_created_idx ON bluearc.orders (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS order_items_order_idx ON bluearc.order_items (order_id);
CREATE INDEX IF NOT EXISTS wallet_ledger_user_created_idx ON bluearc.wallet_ledger (user_id, created_at DESC);

ALTER TABLE bluearc.product_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE bluearc.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE bluearc.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE bluearc.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE bluearc.wallet_ledger ENABLE ROW LEVEL SECURITY;

-- Only active catalogue rows are publicly readable. No client role receives write grants.
DROP POLICY IF EXISTS product_categories_public_read ON bluearc.product_categories;
CREATE POLICY product_categories_public_read ON bluearc.product_categories
  FOR SELECT TO anon, authenticated USING (is_active = true);
DROP POLICY IF EXISTS products_public_read ON bluearc.products;
CREATE POLICY products_public_read ON bluearc.products
  FOR SELECT TO anon, authenticated USING (is_active = true);

DROP POLICY IF EXISTS orders_owner_read ON bluearc.orders;
CREATE POLICY orders_owner_read ON bluearc.orders
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS order_items_owner_read ON bluearc.order_items;
CREATE POLICY order_items_owner_read ON bluearc.order_items
  FOR SELECT TO authenticated USING (
    EXISTS (
      SELECT 1 FROM bluearc.orders o
      WHERE o.id = order_items.order_id AND o.user_id = (SELECT auth.uid())
    )
  );
DROP POLICY IF EXISTS wallet_ledger_owner_read ON bluearc.wallet_ledger;
CREATE POLICY wallet_ledger_owner_read ON bluearc.wallet_ledger
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

REVOKE ALL ON ALL TABLES IN SCHEMA bluearc FROM PUBLIC, anon, authenticated;
GRANT SELECT ON bluearc.product_categories, bluearc.products TO anon, authenticated;
GRANT SELECT ON bluearc.orders, bluearc.order_items, bluearc.wallet_ledger TO authenticated;

COMMENT ON SCHEMA bluearc IS 'BlueArc Digital Store data; isolated from pre-existing public-schema applications.';
COMMENT ON TABLE bluearc.wallet_ledger IS 'Append-only wallet accounting foundation. No client write policy or grant is enabled.';
