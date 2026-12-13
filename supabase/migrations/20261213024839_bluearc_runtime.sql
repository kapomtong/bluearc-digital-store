-- BlueArc live runtime, isolated from public tables owned by other applications.
-- All Data API access remains closed; trusted server endpoints call only public.bluearc_* RPCs.

ALTER TABLE bluearc.product_categories
  ADD COLUMN IF NOT EXISTS banner_url text;

ALTER TABLE bluearc.orders
  ADD COLUMN IF NOT EXISTS idempotency_key uuid,
  ADD COLUMN IF NOT EXISTS fulfillment_note text;

CREATE UNIQUE INDEX IF NOT EXISTS orders_idempotency_key_uidx
  ON bluearc.orders (idempotency_key) WHERE idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS bluearc.customer_profiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  display_name text,
  avatar_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS bluearc.wallet_accounts (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE RESTRICT,
  balance numeric(12,2) NOT NULL DEFAULT 0 CHECK (balance >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS bluearc.truemoney_topups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  request_key uuid NOT NULL UNIQUE,
  gift_link_hash text NOT NULL,
  status text NOT NULL DEFAULT 'processing' CHECK (status IN ('processing','success','error','unknown')),
  amount numeric(12,2) CHECK (amount IS NULL OR amount > 0),
  provider_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS truemoney_topups_active_gift_hash_uidx
  ON bluearc.truemoney_topups (gift_link_hash)
  WHERE status IN ('processing','success','unknown');
CREATE INDEX IF NOT EXISTS truemoney_topups_user_created_idx
  ON bluearc.truemoney_topups (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS bluearc.store_settings (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  truewallet_phone text,
  media_assets jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(media_assets) = 'object'),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO bluearc.store_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS bluearc.media_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slot text NOT NULL UNIQUE,
  object_key text NOT NULL,
  public_url text NOT NULL,
  aspect_ratio text NOT NULL,
  width integer NOT NULL CHECK (width > 0),
  height integer NOT NULL CHECK (height > 0),
  crop_metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(crop_metadata) = 'object'),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS bluearc.admin_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(details) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_audit_created_idx ON bluearc.admin_audit (created_at DESC);

ALTER TABLE bluearc.customer_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE bluearc.wallet_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE bluearc.truemoney_topups ENABLE ROW LEVEL SECURITY;
ALTER TABLE bluearc.store_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE bluearc.media_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE bluearc.admin_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON SCHEMA bluearc FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL TABLES IN SCHEMA bluearc FROM PUBLIC, anon, authenticated;
REVOKE ALL ON SCHEMA bluearc FROM service_role;
REVOKE ALL ON ALL TABLES IN SCHEMA bluearc FROM service_role;

CREATE OR REPLACE FUNCTION public.bluearc_user_bootstrap(p_user_id uuid, p_email text, p_display_name text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_balance numeric(12,2);
BEGIN
  IF p_user_id IS NULL OR p_email IS NULL OR length(trim(p_email)) = 0 THEN
    RAISE EXCEPTION 'INVALID_USER';
  END IF;
  INSERT INTO bluearc.customer_profiles (user_id, email, display_name)
  VALUES (p_user_id, lower(trim(p_email)), nullif(trim(p_display_name), ''))
  ON CONFLICT (user_id) DO UPDATE SET email = EXCLUDED.email,
    display_name = COALESCE(EXCLUDED.display_name, bluearc.customer_profiles.display_name), updated_at = now();
  INSERT INTO bluearc.wallet_accounts (user_id) VALUES (p_user_id) ON CONFLICT (user_id) DO NOTHING;
  SELECT balance INTO v_balance FROM bluearc.wallet_accounts WHERE user_id = p_user_id;
  RETURN jsonb_build_object('user_id', p_user_id, 'email', lower(trim(p_email)), 'balance', v_balance);
END;
$$;

CREATE OR REPLACE FUNCTION public.bluearc_public_catalog()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'categories', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('id', c.id, 'slug', c.slug, 'name', c.name_th,
        'description', c.description, 'bannerUrl', c.banner_url, 'sortOrder', c.sort_order)
        ORDER BY c.sort_order, c.name_th)
      FROM bluearc.product_categories c WHERE c.is_active = true
    ), '[]'::jsonb),
    'products', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', p.id, 'sku', p.sku, 'title', p.name_th,
        'shortName', COALESCE(p.metadata->>'shortName', p.sku),
        'type', COALESCE(p.metadata->>'type', p.product_type),
        'categoryId', p.category_id, 'category', c.name_th,
        'price', p.price, 'oldPrice', p.compare_at_price,
        'stock', CASE WHEN p.stock_mode = 'unlimited' THEN NULL ELSE p.stock_quantity END,
        'stockMode', p.stock_mode, 'imageUrl', p.image_url,
        'tone', COALESCE(p.metadata->>'tone', 'blue'),
        'icon', COALESCE(p.metadata->>'icon', '◆'),
        'badge', p.metadata->>'badge', 'sold', COALESCE((SELECT sum(i.quantity)::text
          FROM bluearc.order_items i JOIN bluearc.orders o ON o.id=i.order_id
          WHERE i.product_id=p.id AND o.status IN ('paid','processing','completed')), '0'),
        'rating', COALESCE(p.metadata->>'rating', 'ใหม่'),
        'deliverySpeed', COALESCE(p.metadata->>'deliverySpeed', 'รอดำเนินการ'),
        'description', COALESCE(p.description, ''),
        'highlights', COALESCE(p.metadata->'highlights', '[]'::jsonb),
        'requiresUid', COALESCE((p.metadata->>'requiresUid')::boolean, false),
        'uidLabel', p.metadata->>'uidLabel', 'serverLabel', p.metadata->>'serverLabel',
        'productType', p.product_type, 'isFeatured', p.is_featured
      ) ORDER BY p.sort_order, p.created_at DESC)
      FROM bluearc.products p LEFT JOIN bluearc.product_categories c ON c.id = p.category_id
      WHERE p.is_active = true AND (p.category_id IS NULL OR c.is_active = true)
    ), '[]'::jsonb),
    'media', COALESCE((SELECT media_assets FROM bluearc.store_settings WHERE id = 1), '{}'::jsonb)
  );
$$;

CREATE OR REPLACE FUNCTION public.bluearc_user_wallet(p_user_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_balance numeric(12,2);
BEGIN
  INSERT INTO bluearc.wallet_accounts (user_id) VALUES (p_user_id) ON CONFLICT (user_id) DO NOTHING;
  SELECT balance INTO v_balance FROM bluearc.wallet_accounts WHERE user_id = p_user_id;
  RETURN jsonb_build_object('balance', v_balance,
    'history', COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'id', id, 'direction', direction, 'amount', amount, 'description', description,
      'referenceType', reference_type, 'referenceId', reference_id, 'createdAt', created_at)
      ORDER BY created_at DESC) FROM (
        SELECT id, direction, amount, description, reference_type, reference_id, created_at
        FROM bluearc.wallet_ledger WHERE user_id = p_user_id ORDER BY created_at DESC LIMIT 50
      ) h), '[]'::jsonb));
END;
$$;

CREATE OR REPLACE FUNCTION public.bluearc_user_orders(p_user_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', o.id, 'orderNumber', o.order_number, 'status', o.status, 'total', o.total,
    'paymentMethod', o.payment_method, 'fulfillmentNote', o.fulfillment_note,
    'createdAt', o.created_at,
    'items', COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'productId', i.product_id, 'title', i.product_name_snapshot, 'sku', i.sku_snapshot,
      'quantity', i.quantity, 'unitPrice', i.unit_price, 'metadata', i.item_metadata
    ) ORDER BY i.created_at) FROM bluearc.order_items i WHERE i.order_id = o.id), '[]'::jsonb)
  ) ORDER BY o.created_at DESC), '[]'::jsonb)
  FROM bluearc.orders o WHERE o.user_id = p_user_id;
$$;

CREATE OR REPLACE FUNCTION public.bluearc_topup_start(p_user_id uuid, p_request_key uuid, p_gift_link_hash text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_id uuid; v_status text; v_owner uuid; v_existing_hash text; v_amount numeric; v_message text;
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_request_key::text, 0));
  SELECT id, status, user_id, gift_link_hash, amount, provider_message INTO v_id, v_status, v_owner, v_existing_hash, v_amount, v_message
  FROM bluearc.truemoney_topups WHERE request_key = p_request_key;
  IF FOUND THEN
    IF v_owner <> p_user_id THEN RAISE EXCEPTION 'IDEMPOTENCY_KEY_CONFLICT'; END IF;
    IF v_existing_hash <> p_gift_link_hash THEN RAISE EXCEPTION 'IDEMPOTENCY_KEY_CONFLICT'; END IF;
    RETURN jsonb_build_object('id', v_id, 'status', v_status, 'amount', v_amount, 'message', v_message, 'reused', true);
  END IF;
  BEGIN
    INSERT INTO bluearc.truemoney_topups (user_id, request_key, gift_link_hash, status)
      VALUES (p_user_id, p_request_key, p_gift_link_hash, 'processing') RETURNING id, status INTO v_id, v_status;
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'GIFT_LINK_ALREADY_USED';
  END;
  RETURN jsonb_build_object('id', v_id, 'status', v_status, 'reused', false);
END;
$$;

CREATE OR REPLACE FUNCTION public.bluearc_topup_record_success(p_topup_id uuid, p_amount numeric, p_message text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_topup bluearc.truemoney_topups%ROWTYPE;
BEGIN
  SELECT * INTO v_topup FROM bluearc.truemoney_topups WHERE id = p_topup_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'TOPUP_NOT_FOUND'; END IF;
  IF p_amount IS NULL OR p_amount <> round(p_amount,2) OR round(p_amount,2) <= 0 OR p_amount > 1000000 THEN RAISE EXCEPTION 'INVALID_TOPUP_AMOUNT'; END IF;
  IF v_topup.status = 'success' THEN
    IF v_topup.amount <> round(p_amount,2) THEN RAISE EXCEPTION 'TOPUP_AMOUNT_CONFLICT'; END IF;
    RETURN jsonb_build_object('status','success','amount',v_topup.amount,'reused',true);
  END IF;
  IF v_topup.status <> 'processing' THEN RAISE EXCEPTION 'INVALID_TOPUP_STATUS'; END IF;
  IF v_topup.amount IS NOT NULL AND v_topup.amount <> round(p_amount,2) THEN RAISE EXCEPTION 'TOPUP_AMOUNT_CONFLICT'; END IF;
  UPDATE bluearc.truemoney_topups SET amount=round(p_amount,2),
    provider_message=left(nullif(trim(p_message),''),500),updated_at=now() WHERE id=p_topup_id;
  RETURN jsonb_build_object('status','processing','amount',round(p_amount,2),'reused',v_topup.amount IS NOT NULL);
END;
$$;

CREATE OR REPLACE FUNCTION public.bluearc_topup_finish(p_topup_id uuid, p_amount numeric, p_message text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_topup bluearc.truemoney_topups%ROWTYPE; v_balance numeric(12,2);
BEGIN
  SELECT * INTO v_topup FROM bluearc.truemoney_topups WHERE id = p_topup_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'TOPUP_NOT_FOUND'; END IF;
  IF p_amount IS NULL OR p_amount <> round(p_amount,2) OR round(p_amount,2) <= 0 OR p_amount > 1000000 THEN RAISE EXCEPTION 'INVALID_TOPUP_AMOUNT'; END IF;
  IF v_topup.status = 'success' THEN
    IF v_topup.amount <> round(p_amount,2) THEN RAISE EXCEPTION 'TOPUP_AMOUNT_CONFLICT'; END IF;
    SELECT balance INTO v_balance FROM bluearc.wallet_accounts WHERE user_id = v_topup.user_id;
    RETURN jsonb_build_object('status','success','amount',v_topup.amount,'balance',v_balance,'id',v_topup.id,'reused',true);
  END IF;
  IF v_topup.status <> 'processing' THEN RAISE EXCEPTION 'INVALID_TOPUP_COMPLETION'; END IF;
  IF v_topup.amount IS NOT NULL AND v_topup.amount <> round(p_amount,2) THEN RAISE EXCEPTION 'TOPUP_AMOUNT_CONFLICT'; END IF;
  INSERT INTO bluearc.wallet_accounts (user_id) VALUES (v_topup.user_id) ON CONFLICT (user_id) DO NOTHING;
  SELECT balance INTO v_balance FROM bluearc.wallet_accounts WHERE user_id = v_topup.user_id FOR UPDATE;
  UPDATE bluearc.wallet_accounts SET balance = balance + round(p_amount,2), updated_at = now() WHERE user_id = v_topup.user_id;
  INSERT INTO bluearc.wallet_ledger (user_id, direction, amount, reference_type, reference_id,
    idempotency_key, description, metadata)
  VALUES (v_topup.user_id, 'credit', round(p_amount,2), 'truemoney_gift', v_topup.id::text,
    'truemoney:' || v_topup.id::text, 'เติมเงินผ่าน TrueMoney Gift', jsonb_build_object('topupId',v_topup.id));
  UPDATE bluearc.truemoney_topups SET status = 'success', amount = round(p_amount,2),
    provider_message = left(nullif(trim(p_message), ''), 500), updated_at = now() WHERE id = v_topup.id;
  RETURN jsonb_build_object('status','success','amount',round(p_amount,2),'balance',v_balance + round(p_amount,2),'id',v_topup.id,'reused',false);
END;
$$;

CREATE OR REPLACE FUNCTION public.bluearc_topup_fail(p_topup_id uuid, p_status text, p_message text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_status text;
BEGIN
  IF p_status NOT IN ('error','unknown') THEN RAISE EXCEPTION 'INVALID_TOPUP_STATUS'; END IF;
  IF p_status='error' AND EXISTS (SELECT 1 FROM bluearc.truemoney_topups WHERE id=p_topup_id AND amount IS NOT NULL) THEN
    RAISE EXCEPTION 'TOPUP_CREDIT_PENDING';
  END IF;
  UPDATE bluearc.truemoney_topups SET status = p_status,
    provider_message = left(nullif(trim(p_message), ''), 500), updated_at = now()
    WHERE id = p_topup_id AND status = 'processing' RETURNING status INTO v_status;
  IF v_status IS NULL THEN
    SELECT status INTO v_status FROM bluearc.truemoney_topups WHERE id = p_topup_id;
  END IF;
  IF v_status IS NULL THEN RAISE EXCEPTION 'TOPUP_NOT_FOUND'; END IF;
  RETURN jsonb_build_object('status',v_status);
END;
$$;

CREATE OR REPLACE FUNCTION public.bluearc_admin_reconcile_topup(p_topup_id uuid, p_resolution text, p_amount numeric, p_note text, p_actor uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_topup bluearc.truemoney_topups%ROWTYPE; v_result jsonb;
BEGIN
  IF p_resolution NOT IN ('success','error') THEN RAISE EXCEPTION 'INVALID_TOPUP_STATUS'; END IF;
  SELECT * INTO v_topup FROM bluearc.truemoney_topups WHERE id=p_topup_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'TOPUP_NOT_FOUND'; END IF;
  IF v_topup.status='success' THEN
    IF p_resolution<>'success' OR p_amount IS NULL OR p_amount<>round(p_amount,2) OR v_topup.amount<>round(p_amount,2) THEN
      RAISE EXCEPTION 'TOPUP_AMOUNT_CONFLICT';
    END IF;
    RETURN jsonb_build_object('status','success','amount',v_topup.amount,'id',v_topup.id,'reused',true);
  END IF;
  IF v_topup.status NOT IN ('processing','unknown') THEN RAISE EXCEPTION 'INVALID_TOPUP_STATUS'; END IF;
  IF v_topup.status='processing' AND v_topup.updated_at > now()-interval '5 minutes' THEN
    RAISE EXCEPTION 'TOPUP_RECONCILIATION_PENDING';
  END IF;
  IF p_resolution='success' THEN
    IF p_amount IS NULL OR p_amount<>round(p_amount,2) OR round(p_amount,2)<=0 OR p_amount>1000000 THEN RAISE EXCEPTION 'INVALID_TOPUP_AMOUNT'; END IF;
    IF v_topup.amount IS NOT NULL AND v_topup.amount<>round(p_amount,2) THEN RAISE EXCEPTION 'TOPUP_AMOUNT_CONFLICT'; END IF;
    UPDATE bluearc.truemoney_topups SET status='processing',amount=round(p_amount,2),
      provider_message=left(nullif(trim(COALESCE(p_note,'')),''),500),updated_at=now() WHERE id=p_topup_id;
    v_result := public.bluearc_topup_finish(p_topup_id,p_amount,p_note);
  ELSE
    IF v_topup.amount IS NOT NULL THEN RAISE EXCEPTION 'TOPUP_CREDIT_PENDING'; END IF;
    UPDATE bluearc.truemoney_topups SET status='error',
      provider_message=left(nullif(trim(COALESCE(p_note,'')),''),500),updated_at=now() WHERE id=p_topup_id;
    v_result := jsonb_build_object('status','error','id',p_topup_id,'reused',false);
  END IF;
  INSERT INTO bluearc.admin_audit(actor_user_id,action,entity_type,entity_id,details)
    VALUES(p_actor,'reconcile','truemoney_topup',p_topup_id::text,
      jsonb_build_object('resolution',p_resolution,'amount',CASE WHEN p_resolution='success' THEN round(p_amount,2) ELSE NULL END));
  RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION public.bluearc_checkout(p_user_id uuid, p_product_id uuid, p_quantity integer,
  p_request_key uuid, p_item_metadata jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_product bluearc.products%ROWTYPE; v_balance numeric(12,2); v_total numeric(12,2);
  v_order_id uuid; v_order_number text; v_existing bluearc.orders%ROWTYPE; v_profile_email text;
  v_order_created_at timestamptz;
BEGIN
  IF p_quantity IS NULL OR p_quantity < 1 OR p_quantity > 20 OR p_request_key IS NULL THEN RAISE EXCEPTION 'INVALID_ORDER'; END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_request_key::text, 0));
  SELECT * INTO v_existing FROM bluearc.orders WHERE idempotency_key = p_request_key;
  IF FOUND THEN
    IF v_existing.user_id <> p_user_id THEN RAISE EXCEPTION 'IDEMPOTENCY_KEY_CONFLICT'; END IF;
    IF NOT EXISTS (SELECT 1 FROM bluearc.order_items i WHERE i.order_id = v_existing.id
      AND i.product_id = p_product_id AND i.quantity = p_quantity
      AND i.item_metadata = COALESCE(p_item_metadata,'{}'::jsonb)) THEN
      RAISE EXCEPTION 'IDEMPOTENCY_KEY_CONFLICT';
    END IF;
    RETURN jsonb_build_object('id',v_existing.id,'orderNumber',v_existing.order_number,'status',v_existing.status,
      'total',v_existing.total,'paymentMethod',v_existing.payment_method,'createdAt',v_existing.created_at,
      'items',COALESCE((SELECT jsonb_agg(jsonb_build_object('productId',i.product_id,'title',i.product_name_snapshot,
        'sku',i.sku_snapshot,'quantity',i.quantity,'unitPrice',i.unit_price,'metadata',i.item_metadata)
        ORDER BY i.created_at) FROM bluearc.order_items i WHERE i.order_id=v_existing.id),'[]'::jsonb),'reused',true);
  END IF;
  SELECT * INTO v_product FROM bluearc.products WHERE id = p_product_id AND is_active = true FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'PRODUCT_NOT_AVAILABLE'; END IF;
  IF v_product.product_type <> 'digital' THEN RAISE EXCEPTION 'PRODUCT_FULFILLMENT_UNAVAILABLE'; END IF;
  IF v_product.stock_mode = 'tracked' AND (v_product.stock_quantity IS NULL OR v_product.stock_quantity < p_quantity) THEN
    RAISE EXCEPTION 'INSUFFICIENT_STOCK';
  END IF;
  v_total := round(v_product.price * p_quantity, 2);
  INSERT INTO bluearc.wallet_accounts (user_id) VALUES (p_user_id) ON CONFLICT (user_id) DO NOTHING;
  SELECT balance INTO v_balance FROM bluearc.wallet_accounts WHERE user_id = p_user_id FOR UPDATE;
  IF v_balance < v_total THEN RAISE EXCEPTION 'INSUFFICIENT_BALANCE'; END IF;
  v_order_number := 'BA-' || to_char(now() at time zone 'utc', 'YYMMDDHH24MISS') || '-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,6));
  SELECT email INTO v_profile_email FROM bluearc.customer_profiles WHERE user_id = p_user_id;
  INSERT INTO bluearc.orders (order_number, user_id, status, subtotal, discount, total, payment_method,
    customer_metadata, idempotency_key)
  VALUES (v_order_number, p_user_id, 'processing', v_total, 0, v_total, 'wallet',
    jsonb_build_object('email',v_profile_email), p_request_key) RETURNING id, created_at INTO v_order_id, v_order_created_at;
  INSERT INTO bluearc.order_items (order_id, product_id, product_name_snapshot, sku_snapshot, quantity,
    unit_price, line_total, item_metadata)
  VALUES (v_order_id, v_product.id, v_product.name_th, v_product.sku, p_quantity, v_product.price,
    v_total, COALESCE(p_item_metadata,'{}'::jsonb));
  IF v_product.stock_mode = 'tracked' THEN
    UPDATE bluearc.products SET stock_quantity = stock_quantity - p_quantity, updated_at = now() WHERE id = v_product.id;
  END IF;
  UPDATE bluearc.wallet_accounts SET balance = balance - v_total, updated_at = now() WHERE user_id = p_user_id;
  INSERT INTO bluearc.wallet_ledger (user_id, direction, amount, reference_type, reference_id,
    idempotency_key, description, metadata)
  VALUES (p_user_id, 'debit', v_total, 'order', v_order_id::text, 'order:' || p_request_key::text,
    'ชำระคำสั่งซื้อ ' || v_order_number, jsonb_build_object('orderId',v_order_id));
  RETURN jsonb_build_object('id',v_order_id,'orderNumber',v_order_number,'status','processing','total',v_total,
    'paymentMethod','wallet','createdAt',v_order_created_at,
    'items',COALESCE((SELECT jsonb_agg(jsonb_build_object('productId',i.product_id,'title',i.product_name_snapshot,
      'sku',i.sku_snapshot,'quantity',i.quantity,'unitPrice',i.unit_price,'metadata',i.item_metadata)
      ORDER BY i.created_at) FROM bluearc.order_items i WHERE i.order_id=v_order_id),'[]'::jsonb),'reused',false);
END;
$$;

CREATE OR REPLACE FUNCTION public.bluearc_admin_categories()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object('id',id,'slug',slug,'name',name_th,'description',description,
    'bannerUrl',banner_url,'sortOrder',sort_order,'isActive',is_active) ORDER BY sort_order,name_th),'[]'::jsonb)
  FROM bluearc.product_categories;
$$;

CREATE OR REPLACE FUNCTION public.bluearc_admin_products()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id',p.id,'sku',p.sku,'title',p.name_th,'shortName',COALESCE(p.metadata->>'shortName',p.sku),
    'type',COALESCE(p.metadata->>'type',p.product_type),'categoryId',p.category_id,'category',c.name_th,
    'price',p.price,'oldPrice',p.compare_at_price,'stock',p.stock_quantity,'stockMode',p.stock_mode,
    'imageUrl',p.image_url,'tone',COALESCE(p.metadata->>'tone','blue'),'icon',COALESCE(p.metadata->>'icon','◆'),
    'badge',p.metadata->>'badge','sold',COALESCE((SELECT sum(i.quantity)::text FROM bluearc.order_items i
      JOIN bluearc.orders o ON o.id=i.order_id WHERE i.product_id=p.id AND o.status IN ('paid','processing','completed')),'0'),
    'rating',COALESCE(p.metadata->>'rating','ใหม่'),
    'deliverySpeed',COALESCE(p.metadata->>'deliverySpeed','รอดำเนินการ'),'description',COALESCE(p.description,''),
    'highlights',COALESCE(p.metadata->'highlights','[]'::jsonb),'requiresUid',COALESCE((p.metadata->>'requiresUid')::boolean,false),
    'uidLabel',p.metadata->>'uidLabel','serverLabel',p.metadata->>'serverLabel','productType',p.product_type,
    'isFeatured',p.is_featured,'isActive',p.is_active,'sortOrder',p.sort_order)
    ORDER BY p.sort_order,p.created_at DESC), '[]'::jsonb)
  FROM bluearc.products p LEFT JOIN bluearc.product_categories c ON c.id=p.category_id;
$$;

CREATE OR REPLACE FUNCTION public.bluearc_admin_save_category(p_category jsonb, p_actor uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_id uuid; v_name text; v_slug text; v_result jsonb;
BEGIN
  v_id := nullif(p_category->>'id','')::uuid;
  v_name := trim(COALESCE(p_category->>'name',''));
  IF length(v_name) < 1 OR length(v_name) > 120 THEN RAISE EXCEPTION 'INVALID_CATEGORY_NAME'; END IF;
  v_slug := lower(trim(COALESCE(nullif(p_category->>'slug',''), regexp_replace(v_name,'[^[:alnum:]]+','-','g'))));
  IF v_slug = '' THEN v_slug := 'category-' || substr(gen_random_uuid()::text,1,8); END IF;
  IF v_id IS NULL THEN
    INSERT INTO bluearc.product_categories (slug,name_th,description,banner_url,sort_order,is_active)
    VALUES (v_slug,v_name,nullif(trim(p_category->>'description'),''),nullif(trim(p_category->>'bannerUrl'),''),
      COALESCE((p_category->>'sortOrder')::integer,0),COALESCE((p_category->>'isActive')::boolean,true)) RETURNING id INTO v_id;
  ELSE
    UPDATE bluearc.product_categories SET slug=v_slug,name_th=v_name,
      description=nullif(trim(p_category->>'description'),''),banner_url=nullif(trim(p_category->>'bannerUrl'),''),
      sort_order=COALESCE((p_category->>'sortOrder')::integer,0),is_active=COALESCE((p_category->>'isActive')::boolean,true),updated_at=now()
      WHERE id=v_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'CATEGORY_NOT_FOUND'; END IF;
  END IF;
  INSERT INTO bluearc.admin_audit(actor_user_id,action,entity_type,entity_id,details)
    VALUES(p_actor,CASE WHEN p_category ? 'id' THEN 'update' ELSE 'create' END,'category',v_id::text,jsonb_build_object('name',v_name));
  SELECT jsonb_build_object('id',id,'slug',slug,'name',name_th,'description',description,'bannerUrl',banner_url,
    'sortOrder',sort_order,'isActive',is_active) INTO v_result FROM bluearc.product_categories WHERE id=v_id;
  RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION public.bluearc_admin_delete_category(p_id uuid, p_actor uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_name text;
BEGIN
  IF EXISTS (SELECT 1 FROM bluearc.products WHERE category_id=p_id) THEN RAISE EXCEPTION 'CATEGORY_HAS_PRODUCTS'; END IF;
  DELETE FROM bluearc.product_categories WHERE id=p_id RETURNING name_th INTO v_name;
  IF v_name IS NULL THEN RAISE EXCEPTION 'CATEGORY_NOT_FOUND'; END IF;
  INSERT INTO bluearc.admin_audit(actor_user_id,action,entity_type,entity_id,details)
    VALUES(p_actor,'delete','category',p_id::text,jsonb_build_object('name',v_name));
  RETURN jsonb_build_object('deleted',true,'id',p_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.bluearc_admin_save_product(p_product jsonb, p_actor uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_id uuid; v_sku text; v_name text; v_price numeric(12,2); v_old_price numeric(12,2); v_stock_mode text; v_stock integer;
  v_category_id uuid; v_meta jsonb; v_type text; v_result jsonb;
BEGIN
  v_id := nullif(p_product->>'id','')::uuid;
  v_name := trim(COALESCE(p_product->>'title',''));
  v_price := (p_product->>'price')::numeric;
  v_old_price := nullif(p_product->>'oldPrice','')::numeric;
  v_stock_mode := COALESCE(nullif(p_product->>'stockMode',''),'tracked');
  v_stock := nullif(p_product->>'stock','')::integer;
  v_category_id := nullif(p_product->>'categoryId','')::uuid;
  v_type := COALESCE(nullif(p_product->>'productType',''),'digital');
  IF length(v_name)<1 OR length(v_name)>180 OR v_price IS NULL OR v_price<=0 OR v_price>10000000
    OR (v_old_price IS NOT NULL AND (v_old_price<=v_price OR v_old_price>10000000)) THEN RAISE EXCEPTION 'INVALID_PRODUCT'; END IF;
  IF v_stock_mode NOT IN ('tracked','unlimited') OR (v_stock_mode='tracked' AND (v_stock IS NULL OR v_stock<0)) THEN RAISE EXCEPTION 'INVALID_STOCK'; END IF;
  IF v_type NOT IN ('digital','game_topup','wallet','angpao','mini_game') THEN RAISE EXCEPTION 'INVALID_PRODUCT_TYPE'; END IF;
  IF v_category_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM bluearc.product_categories WHERE id=v_category_id) THEN RAISE EXCEPTION 'CATEGORY_NOT_FOUND'; END IF;
  v_sku := COALESCE(nullif(trim(p_product->>'sku'),''),'BA-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,10)));
  v_meta := COALESCE(p_product->'metadata','{}'::jsonb) || jsonb_build_object(
    'shortName',COALESCE(nullif(p_product->>'shortName',''),left(upper(v_name),8)),
    'type',COALESCE(p_product->>'type',v_type),'tone',COALESCE(p_product->>'tone','blue'),
    'icon',COALESCE(p_product->>'icon','◆'),
    'rating',COALESCE(p_product->>'rating','ใหม่'),'deliverySpeed',COALESCE(p_product->>'deliverySpeed','รอดำเนินการ'),
    'highlights',COALESCE(p_product->'highlights','[]'::jsonb),
    'requiresUid',COALESCE((p_product->>'requiresUid')::boolean,false),
    'uidLabel',nullif(trim(p_product->>'uidLabel'),''),
    'serverLabel',nullif(trim(p_product->>'serverLabel'),''),
    'badge',nullif(trim(p_product->>'badge'),''));
  IF v_id IS NULL THEN
    INSERT INTO bluearc.products(category_id,sku,name_th,description,product_type,price,compare_at_price,image_url,
      stock_mode,stock_quantity,is_featured,is_active,sort_order,metadata)
    VALUES(v_category_id,v_sku,v_name,nullif(trim(p_product->>'description'),''),v_type,v_price,
      v_old_price,nullif(trim(p_product->>'imageUrl'),''),v_stock_mode,
      CASE WHEN v_stock_mode='tracked' THEN v_stock ELSE NULL END,COALESCE((p_product->>'isFeatured')::boolean,false),
      COALESCE((p_product->>'isActive')::boolean,true),COALESCE((p_product->>'sortOrder')::integer,0),v_meta)
    RETURNING id INTO v_id;
  ELSE
    UPDATE bluearc.products SET category_id=v_category_id,sku=v_sku,name_th=v_name,
      description=nullif(trim(p_product->>'description'),''),product_type=v_type,price=v_price,
      compare_at_price=v_old_price,image_url=nullif(trim(p_product->>'imageUrl'),''),
      stock_mode=v_stock_mode,stock_quantity=CASE WHEN v_stock_mode='tracked' THEN v_stock ELSE NULL END,
      is_featured=COALESCE((p_product->>'isFeatured')::boolean,false),is_active=COALESCE((p_product->>'isActive')::boolean,true),
      sort_order=COALESCE((p_product->>'sortOrder')::integer,0),metadata=v_meta,updated_at=now()
      WHERE id=v_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'PRODUCT_NOT_FOUND'; END IF;
  END IF;
  INSERT INTO bluearc.admin_audit(actor_user_id,action,entity_type,entity_id,details)
    VALUES(p_actor,CASE WHEN p_product ? 'id' THEN 'update' ELSE 'create' END,'product',v_id::text,jsonb_build_object('name',v_name,'sku',v_sku));
  SELECT jsonb_build_object('id',p.id,'sku',p.sku,'title',p.name_th,'shortName',p.metadata->>'shortName',
    'type',p.metadata->>'type','categoryId',p.category_id,'category',c.name_th,'price',p.price,'oldPrice',p.compare_at_price,
    'stock',p.stock_quantity,'stockMode',p.stock_mode,'imageUrl',p.image_url,'tone',p.metadata->>'tone','icon',p.metadata->>'icon',
    'badge',p.metadata->>'badge','sold',COALESCE((SELECT sum(i.quantity)::text FROM bluearc.order_items i
      JOIN bluearc.orders o ON o.id=i.order_id WHERE i.product_id=p.id AND o.status IN ('paid','processing','completed')),'0'),
    'rating',p.metadata->>'rating','deliverySpeed',p.metadata->>'deliverySpeed',
    'description',p.description,'highlights',COALESCE(p.metadata->'highlights','[]'::jsonb),
    'requiresUid',COALESCE((p.metadata->>'requiresUid')::boolean,false),'uidLabel',p.metadata->>'uidLabel',
    'serverLabel',p.metadata->>'serverLabel','productType',p.product_type,'isFeatured',p.is_featured,'isActive',p.is_active,
    'sortOrder',p.sort_order) INTO v_result FROM bluearc.products p LEFT JOIN bluearc.product_categories c ON c.id=p.category_id WHERE p.id=v_id;
  RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION public.bluearc_admin_delete_product(p_id uuid, p_actor uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_name text; v_archived boolean := false;
BEGIN
  IF EXISTS (SELECT 1 FROM bluearc.order_items WHERE product_id=p_id) THEN
    UPDATE bluearc.products SET is_active=false,updated_at=now() WHERE id=p_id RETURNING name_th INTO v_name;
    v_archived := true;
  ELSE
    DELETE FROM bluearc.products WHERE id=p_id RETURNING name_th INTO v_name;
  END IF;
  IF v_name IS NULL THEN RAISE EXCEPTION 'PRODUCT_NOT_FOUND'; END IF;
  INSERT INTO bluearc.admin_audit(actor_user_id,action,entity_type,entity_id,details)
    VALUES(p_actor,CASE WHEN v_archived THEN 'archive' ELSE 'delete' END,'product',p_id::text,jsonb_build_object('name',v_name));
  RETURN jsonb_build_object('deleted',NOT v_archived,'archived',v_archived,'id',p_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.bluearc_admin_get_settings()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object('truewalletPhone',truewallet_phone,'media',media_assets)
  FROM bluearc.store_settings WHERE id=1;
$$;

CREATE OR REPLACE FUNCTION public.bluearc_admin_save_settings(p_phone text, p_media jsonb, p_actor uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_phone text;
BEGIN
  v_phone := regexp_replace(COALESCE(p_phone,''),'[[:space:]-]','','g');
  IF v_phone <> '' AND v_phone !~ '^(0[0-9]{9}|\+66[0-9]{9})$' THEN RAISE EXCEPTION 'INVALID_PHONE'; END IF;
  IF p_media IS NOT NULL AND jsonb_typeof(p_media)<>'object' THEN RAISE EXCEPTION 'INVALID_MEDIA'; END IF;
  UPDATE bluearc.store_settings SET truewallet_phone=nullif(v_phone,''),media_assets=COALESCE(p_media,media_assets),updated_by=p_actor,updated_at=now() WHERE id=1;
  INSERT INTO bluearc.admin_audit(actor_user_id,action,entity_type,details)
    VALUES(p_actor,'update','store_settings',jsonb_build_object('phoneConfigured',v_phone<>''));
  RETURN public.bluearc_admin_get_settings();
END;
$$;

CREATE OR REPLACE FUNCTION public.bluearc_admin_save_asset(p_slot text, p_object_key text, p_public_url text,
  p_aspect_ratio text, p_width integer, p_height integer, p_crop jsonb, p_actor uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_asset jsonb;
BEGIN
  IF p_slot !~ '^[a-z0-9_-]{2,80}$' OR p_object_key !~ '^bluearc/[a-z0-9_-]+/[a-zA-Z0-9._-]+$' OR p_public_url !~ '^https://[a-z0-9-]+\.supabase\.co/storage/v1/object/public/bluearc-media/' THEN
    RAISE EXCEPTION 'INVALID_ASSET';
  END IF;
  IF p_width<1 OR p_height<1 OR jsonb_typeof(COALESCE(p_crop,'{}'::jsonb))<>'object' THEN RAISE EXCEPTION 'INVALID_CROP'; END IF;
  INSERT INTO bluearc.media_assets(slot,object_key,public_url,aspect_ratio,width,height,crop_metadata,created_by)
    VALUES(p_slot,p_object_key,p_public_url,p_aspect_ratio,p_width,p_height,COALESCE(p_crop,'{}'::jsonb),p_actor)
    ON CONFLICT(slot) DO UPDATE SET object_key=EXCLUDED.object_key,public_url=EXCLUDED.public_url,
      aspect_ratio=EXCLUDED.aspect_ratio,width=EXCLUDED.width,height=EXCLUDED.height,
      crop_metadata=EXCLUDED.crop_metadata,created_by=EXCLUDED.created_by,updated_at=now();
  UPDATE bluearc.store_settings SET media_assets=media_assets || jsonb_build_object(p_slot,p_public_url),updated_by=p_actor,updated_at=now() WHERE id=1;
  INSERT INTO bluearc.admin_audit(actor_user_id,action,entity_type,entity_id,details)
    VALUES(p_actor,'upload','media_asset',p_slot,jsonb_build_object('aspectRatio',p_aspect_ratio,'width',p_width,'height',p_height));
  SELECT jsonb_build_object('slot',slot,'url',public_url,'aspectRatio',aspect_ratio,'width',width,'height',height)
    INTO v_asset FROM bluearc.media_assets WHERE slot=p_slot;
  RETURN v_asset;
END;
$$;

CREATE OR REPLACE FUNCTION public.bluearc_admin_orders()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object('id',o.id,'orderNumber',o.order_number,'userId',o.user_id,
    'email',p.email,'status',o.status,'total',o.total,'createdAt',o.created_at,'fulfillmentNote',o.fulfillment_note,
    'items',COALESCE((SELECT jsonb_agg(jsonb_build_object('title',i.product_name_snapshot,'sku',i.sku_snapshot,
      'quantity',i.quantity,'unitPrice',i.unit_price,'metadata',i.item_metadata)) FROM bluearc.order_items i WHERE i.order_id=o.id),'[]'::jsonb))
    ORDER BY o.created_at DESC),'[]'::jsonb)
  FROM bluearc.orders o LEFT JOIN bluearc.customer_profiles p ON p.user_id=o.user_id;
$$;

CREATE OR REPLACE FUNCTION public.bluearc_admin_update_order(p_id uuid, p_status text, p_note text, p_actor uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_order bluearc.orders%ROWTYPE; v_balance numeric(12,2);
BEGIN
  IF p_status NOT IN ('processing','completed','failed','cancelled') THEN RAISE EXCEPTION 'INVALID_ORDER_STATUS'; END IF;
  SELECT * INTO v_order FROM bluearc.orders WHERE id=p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ORDER_NOT_FOUND'; END IF;
  IF v_order.status IN ('completed','failed','cancelled') AND p_status<>v_order.status THEN RAISE EXCEPTION 'ORDER_FINALIZED'; END IF;
  IF p_status IN ('failed','cancelled') AND v_order.payment_method='wallet' AND v_order.status='processing' THEN
    INSERT INTO bluearc.wallet_accounts(user_id) VALUES(v_order.user_id) ON CONFLICT(user_id) DO NOTHING;
    SELECT balance INTO v_balance FROM bluearc.wallet_accounts WHERE user_id=v_order.user_id FOR UPDATE;
    INSERT INTO bluearc.wallet_ledger(user_id,direction,amount,reference_type,reference_id,idempotency_key,description,metadata)
      VALUES(v_order.user_id,'credit',v_order.total,'order_refund',v_order.id::text,'refund:'||v_order.id::text,
        'คืนเครดิตคำสั่งซื้อ '||v_order.order_number,jsonb_build_object('orderId',v_order.id))
      ON CONFLICT(idempotency_key) DO NOTHING;
    IF FOUND THEN
      UPDATE bluearc.wallet_accounts SET balance=balance+v_order.total,updated_at=now() WHERE user_id=v_order.user_id;
      UPDATE bluearc.products p SET stock_quantity=p.stock_quantity+restocked.quantity,updated_at=now()
        FROM (SELECT product_id,sum(quantity)::integer AS quantity FROM bluearc.order_items
          WHERE order_id=v_order.id AND product_id IS NOT NULL GROUP BY product_id) restocked
        WHERE p.id=restocked.product_id AND p.stock_mode='tracked';
    END IF;
  END IF;
  UPDATE bluearc.orders SET status=p_status,fulfillment_note=nullif(left(trim(COALESCE(p_note,'')),1000),''),updated_at=now() WHERE id=p_id;
  INSERT INTO bluearc.admin_audit(actor_user_id,action,entity_type,entity_id,details)
    VALUES(p_actor,'update_status','order',p_id::text,jsonb_build_object('status',p_status));
  RETURN jsonb_build_object('id',p_id,'orderNumber',v_order.order_number,'status',p_status,'total',v_order.total);
END;
$$;

CREATE OR REPLACE FUNCTION public.bluearc_admin_members()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object('userId',p.user_id,'email',p.email,'displayName',p.display_name,
    'balance',COALESCE(w.balance,0),'createdAt',p.created_at) ORDER BY p.created_at DESC),'[]'::jsonb)
  FROM bluearc.customer_profiles p LEFT JOIN bluearc.wallet_accounts w ON w.user_id=p.user_id;
$$;

CREATE OR REPLACE FUNCTION public.bluearc_admin_topups()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object('id',t.id,'email',p.email,'status',t.status,'amount',t.amount,
    'message',t.provider_message,'createdAt',t.created_at,'updatedAt',t.updated_at) ORDER BY t.created_at DESC),'[]'::jsonb)
  FROM bluearc.truemoney_topups t LEFT JOIN bluearc.customer_profiles p ON p.user_id=t.user_id;
$$;

CREATE OR REPLACE FUNCTION public.bluearc_admin_audit()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object('id',a.id,'actorEmail',p.email,'action',a.action,
    'entityType',a.entity_type,'entityId',a.entity_id,'details',a.details,'createdAt',a.created_at)
    ORDER BY a.created_at DESC),'[]'::jsonb)
  FROM (SELECT * FROM bluearc.admin_audit ORDER BY created_at DESC LIMIT 200) a
  LEFT JOIN bluearc.customer_profiles p ON p.user_id=a.actor_user_id;
$$;

CREATE OR REPLACE FUNCTION public.bluearc_admin_summary()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'grossSales',COALESCE((SELECT sum(total) FROM bluearc.orders WHERE status IN ('paid','processing','completed')),0),
    'orders', (SELECT count(*) FROM bluearc.orders),
    'processingOrders',(SELECT count(*) FROM bluearc.orders WHERE status='processing'),
    'walletCredits',COALESCE((SELECT sum(amount) FROM bluearc.wallet_ledger WHERE direction='credit'),0),
    'members',(SELECT count(*) FROM bluearc.customer_profiles),
    'activeProducts',(SELECT count(*) FROM bluearc.products WHERE is_active),
    'lowStock',(SELECT count(*) FROM bluearc.products WHERE is_active AND stock_mode='tracked' AND stock_quantity<=5),
    'ordersRecent',(SELECT count(*) FROM bluearc.orders WHERE created_at>=now()-interval '7 days')
  );
$$;

-- RPC execution is restricted to the trusted server role. User/admin authorization is enforced by the server.
REVOKE ALL ON FUNCTION public.bluearc_user_bootstrap(uuid,text,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bluearc_public_catalog() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bluearc_user_wallet(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bluearc_user_orders(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bluearc_topup_start(uuid,uuid,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bluearc_topup_record_success(uuid,numeric,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bluearc_topup_finish(uuid,numeric,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bluearc_topup_fail(uuid,text,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bluearc_admin_reconcile_topup(uuid,text,numeric,text,uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bluearc_checkout(uuid,uuid,integer,uuid,jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bluearc_admin_categories() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bluearc_admin_products() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bluearc_admin_save_category(jsonb,uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bluearc_admin_delete_category(uuid,uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bluearc_admin_save_product(jsonb,uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bluearc_admin_delete_product(uuid,uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bluearc_admin_get_settings() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bluearc_admin_save_settings(text,jsonb,uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bluearc_admin_save_asset(text,text,text,text,integer,integer,jsonb,uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bluearc_admin_orders() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bluearc_admin_update_order(uuid,text,text,uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bluearc_admin_members() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bluearc_admin_topups() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bluearc_admin_audit() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bluearc_admin_summary() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bluearc_user_bootstrap(uuid,text,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.bluearc_public_catalog() TO service_role;
GRANT EXECUTE ON FUNCTION public.bluearc_user_wallet(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.bluearc_user_orders(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.bluearc_topup_start(uuid,uuid,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.bluearc_topup_record_success(uuid,numeric,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.bluearc_topup_finish(uuid,numeric,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.bluearc_topup_fail(uuid,text,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.bluearc_admin_reconcile_topup(uuid,text,numeric,text,uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.bluearc_checkout(uuid,uuid,integer,uuid,jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.bluearc_admin_categories() TO service_role;
GRANT EXECUTE ON FUNCTION public.bluearc_admin_products() TO service_role;
GRANT EXECUTE ON FUNCTION public.bluearc_admin_save_category(jsonb,uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.bluearc_admin_delete_category(uuid,uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.bluearc_admin_save_product(jsonb,uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.bluearc_admin_delete_product(uuid,uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.bluearc_admin_get_settings() TO service_role;
GRANT EXECUTE ON FUNCTION public.bluearc_admin_save_settings(text,jsonb,uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.bluearc_admin_save_asset(text,text,text,text,integer,integer,jsonb,uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.bluearc_admin_orders() TO service_role;
GRANT EXECUTE ON FUNCTION public.bluearc_admin_update_order(uuid,text,text,uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.bluearc_admin_members() TO service_role;
GRANT EXECUTE ON FUNCTION public.bluearc_admin_topups() TO service_role;
GRANT EXECUTE ON FUNCTION public.bluearc_admin_audit() TO service_role;
GRANT EXECUTE ON FUNCTION public.bluearc_admin_summary() TO service_role;

COMMENT ON TABLE bluearc.truemoney_topups IS 'TrueMoney Gift attempts; gift link itself is never persisted, only a SHA-256 hash.';
COMMENT ON TABLE bluearc.wallet_ledger IS 'Append-only wallet transactions; credited/debited only by trusted BlueArc RPCs.';
COMMENT ON TABLE bluearc.media_assets IS 'Metadata for public assets stored in the isolated Supabase Storage bucket bluearc-media.';

CREATE OR REPLACE FUNCTION public.bluearc_reject_wallet_ledger_mutation()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'WALLET_LEDGER_APPEND_ONLY';
  RETURN OLD;
END;
$$;
REVOKE ALL ON FUNCTION public.bluearc_reject_wallet_ledger_mutation() FROM PUBLIC, anon, authenticated, service_role;
DROP TRIGGER IF EXISTS bluearc_wallet_ledger_append_only ON bluearc.wallet_ledger;
CREATE TRIGGER bluearc_wallet_ledger_append_only
  BEFORE UPDATE OR DELETE ON bluearc.wallet_ledger
  FOR EACH ROW EXECUTE FUNCTION public.bluearc_reject_wallet_ledger_mutation();
