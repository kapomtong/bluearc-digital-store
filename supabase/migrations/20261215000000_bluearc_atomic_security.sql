-- BlueArc Atomic Security Migration
-- 1. Deterministic idempotency for bluearc_wallet_adjust
-- 2. Atomic promo code redemption (UPDATE ... WHERE used_count < max_uses + row lock)
-- 3. Atomic free spin consumption (UPDATE ... WHERE spins > 0)
-- 4. Atomic stock item claiming (FOR UPDATE SKIP LOCKED)
-- 5. Atomic net-price checkout (bluearc_checkout_v2)
-- 6. Dedicated hashed email_otps table

CREATE TABLE IF NOT EXISTS bluearc.email_otps (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  otp_hash text NOT NULL,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  expires_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE bluearc.email_otps ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON bluearc.email_otps FROM PUBLIC, anon, authenticated, service_role;

-- Update bluearc_wallet_adjust with optional deterministic p_idempotency_key
CREATE OR REPLACE FUNCTION public.bluearc_wallet_adjust(
  p_user_id uuid,
  p_amount numeric,
  p_direction text,
  p_description text,
  p_ref_type text,
  p_ref_id text,
  p_idempotency_key text DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_balance numeric(12,2);
  v_ref_type text := COALESCE(nullif(trim(p_ref_type), ''), 'system');
  v_ref_id text := COALESCE(nullif(trim(p_ref_id), ''), gen_random_uuid()::text);
  v_idem text := COALESCE(
    nullif(trim(p_idempotency_key), ''),
    v_ref_type || ':' || p_direction || ':' || gen_random_uuid()::text
  );
  v_existing_id uuid;
BEGIN
  IF p_user_id IS NULL OR p_amount IS NULL OR p_amount <= 0 OR p_amount <> round(p_amount, 2)
     OR p_direction NOT IN ('credit', 'debit') THEN
    RAISE EXCEPTION 'INVALID_WALLET_ADJUST';
  END IF;

  INSERT INTO bluearc.wallet_accounts (user_id) VALUES (p_user_id) ON CONFLICT (user_id) DO NOTHING;

  -- Idempotency guard when caller supplies deterministic p_idempotency_key
  SELECT id INTO v_existing_id
  FROM bluearc.wallet_ledger
  WHERE idempotency_key = v_idem
  LIMIT 1;

  IF v_existing_id IS NOT NULL THEN
    SELECT balance INTO v_balance FROM bluearc.wallet_accounts WHERE user_id = p_user_id;
    RETURN jsonb_build_object('balance', COALESCE(v_balance, 0), 'idempotent', true);
  END IF;

  IF p_direction = 'debit' THEN
    UPDATE bluearc.wallet_accounts
    SET balance = balance - p_amount, updated_at = now()
    WHERE user_id = p_user_id AND balance >= p_amount
    RETURNING balance INTO v_balance;
    IF v_balance IS NULL THEN
      RAISE EXCEPTION 'INSUFFICIENT_BALANCE';
    END IF;
  ELSE
    UPDATE bluearc.wallet_accounts
    SET balance = balance + p_amount, updated_at = now()
    WHERE user_id = p_user_id
    RETURNING balance INTO v_balance;
  END IF;

  INSERT INTO bluearc.wallet_ledger (user_id, direction, amount, reference_type, reference_id, idempotency_key, description)
  VALUES (
    p_user_id, p_direction, p_amount, v_ref_type, v_ref_id,
    v_idem,
    COALESCE(nullif(trim(p_description), ''), 'ปรับยอดกระเป๋าเงิน')
  );

  RETURN jsonb_build_object('balance', v_balance, 'idempotent', false);
END;
$$;

REVOKE ALL ON FUNCTION public.bluearc_wallet_adjust(uuid, numeric, text, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bluearc_wallet_adjust(uuid, numeric, text, text, text, text, text) TO service_role;

-- Atomic promo code redemption
CREATE OR REPLACE FUNCTION public.bluearc_redeem_promo_code(
  p_user_id uuid,
  p_email text,
  p_code text
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_code_row bluearc.promo_codes%ROWTYPE;
  v_clean_code text := upper(trim(COALESCE(p_code, '')));
  v_user_count integer := 0;
  v_redemption_id text := gen_random_uuid()::text;
  v_new_balance numeric(12,2) := NULL;
  v_free_spins integer := NULL;
BEGIN
  IF p_user_id IS NULL OR v_clean_code = '' THEN
    RAISE EXCEPTION 'INVALID_CODE_INPUT';
  END IF;

  SELECT * INTO v_code_row
  FROM bluearc.promo_codes
  WHERE upper(code) = v_clean_code
  FOR UPDATE;

  IF NOT FOUND OR NOT v_code_row.enabled THEN
    RAISE EXCEPTION 'CODE_NOT_FOUND';
  END IF;

  IF v_code_row.expires_at IS NOT NULL AND v_code_row.expires_at < now() THEN
    RAISE EXCEPTION 'CODE_EXPIRED';
  END IF;

  IF v_code_row.max_uses > 0 AND v_code_row.used_count >= v_code_row.max_uses THEN
    RAISE EXCEPTION 'CODE_MAX_USES_REACHED';
  END IF;

  IF v_code_row.per_user_limit > 0 THEN
    SELECT count(*) INTO v_user_count
    FROM bluearc.promo_redemptions
    WHERE upper(code) = v_clean_code AND user_id = p_user_id;

    IF v_user_count >= v_code_row.per_user_limit THEN
      RAISE EXCEPTION 'CODE_USER_LIMIT_REACHED';
    END IF;
  END IF;

  IF v_code_row.type IN ('discount_percent', 'discount_fixed') THEN
    RETURN jsonb_build_object(
      'type', v_code_row.type,
      'value', v_code_row.value,
      'code', v_code_row.code,
      'discountOnly', true
    );
  END IF;

  UPDATE bluearc.promo_codes
  SET used_count = used_count + 1
  WHERE id = v_code_row.id
    AND (max_uses = 0 OR used_count < max_uses);

  IF NOT FOUND THEN
    RAISE EXCEPTION 'CODE_MAX_USES_REACHED';
  END IF;

  INSERT INTO bluearc.promo_redemptions (id, code, user_id, email, type, value, created_at)
  VALUES (v_redemption_id, v_code_row.code, p_user_id, COALESCE(p_email, ''), v_code_row.type, v_code_row.value, now());

  IF v_code_row.type = 'free_spin' THEN
    INSERT INTO bluearc.free_spins (user_id, spins, updated_at)
    VALUES (p_user_id, GREATEST(1, floor(v_code_row.value)::integer), now())
    ON CONFLICT (user_id) DO UPDATE
      SET spins = bluearc.free_spins.spins + GREATEST(1, floor(v_code_row.value)::integer),
          updated_at = now()
    RETURNING spins INTO v_free_spins;
  ELSIF v_code_row.type = 'wallet_credit' THEN
    INSERT INTO bluearc.wallet_accounts (user_id) VALUES (p_user_id) ON CONFLICT (user_id) DO NOTHING;
    UPDATE bluearc.wallet_accounts
    SET balance = balance + round(v_code_row.value, 2), updated_at = now()
    WHERE user_id = p_user_id
    RETURNING balance INTO v_new_balance;

    INSERT INTO bluearc.wallet_ledger (user_id, direction, amount, reference_type, reference_id, idempotency_key, description)
    VALUES (
      p_user_id,
      'credit',
      round(v_code_row.value, 2),
      'promo_code',
      v_code_row.code,
      'promo_code:' || v_code_row.id || ':' || p_user_id::text || ':' || v_redemption_id,
      'แลกโค้ดรับเงิน ' || v_code_row.code
    );
  END IF;

  RETURN jsonb_build_object(
    'type', v_code_row.type,
    'value', v_code_row.value,
    'code', v_code_row.code,
    'newBalance', v_new_balance,
    'freeSpins', v_free_spins,
    'discountOnly', false
  );
END;
$$;

REVOKE ALL ON FUNCTION public.bluearc_redeem_promo_code(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bluearc_redeem_promo_code(uuid, text, text) TO service_role;

-- Atomic free spin consumption
CREATE OR REPLACE FUNCTION public.bluearc_consume_free_spin(p_user_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_remaining integer;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN jsonb_build_object('used', false, 'remaining', 0);
  END IF;

  UPDATE bluearc.free_spins
  SET spins = spins - 1, updated_at = now()
  WHERE user_id = p_user_id AND spins > 0
  RETURNING spins INTO v_remaining;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('used', false, 'remaining', 0);
  END IF;

  RETURN jsonb_build_object('used', true, 'remaining', v_remaining);
END;
$$;

REVOKE ALL ON FUNCTION public.bluearc_consume_free_spin(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bluearc_consume_free_spin(uuid) TO service_role;

-- Atomic stock item claiming using FOR UPDATE SKIP LOCKED
CREATE OR REPLACE FUNCTION public.bluearc_claim_stock_items(
  p_product_id text,
  p_quantity integer,
  p_order_id uuid DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_claimed text[];
  v_remaining integer := 0;
BEGIN
  IF COALESCE(trim(p_product_id), '') = '' OR p_quantity IS NULL OR p_quantity <= 0 THEN
    RETURN jsonb_build_object('claimed', '[]'::jsonb, 'remaining', 0);
  END IF;

  WITH picked AS (
    SELECT id, secret
    FROM bluearc.stock_items
    WHERE product_id = p_product_id AND status = 'available'
    ORDER BY position ASC, created_at ASC
    LIMIT p_quantity
    FOR UPDATE SKIP LOCKED
  ),
  updated AS (
    UPDATE bluearc.stock_items s
    SET status = 'delivered',
        order_id = COALESCE(p_order_id, s.order_id)
    FROM picked
    WHERE s.id = picked.id
    RETURNING picked.secret
  )
  SELECT array_agg(secret) INTO v_claimed FROM updated;

  IF v_claimed IS NULL OR array_length(v_claimed, 1) < p_quantity THEN
    -- Rollback partial claim inside this subtransaction by raising if caller needs all-or-nothing
    IF v_claimed IS NOT NULL AND array_length(v_claimed, 1) > 0 THEN
      RAISE EXCEPTION 'INSUFFICIENT_STOCK_POOL';
    END IF;
    SELECT count(*)::integer INTO v_remaining
    FROM bluearc.stock_items
    WHERE product_id = p_product_id AND status = 'available';
    RETURN jsonb_build_object('claimed', '[]'::jsonb, 'remaining', v_remaining);
  END IF;

  SELECT count(*)::integer INTO v_remaining
  FROM bluearc.stock_items
  WHERE product_id = p_product_id AND status = 'available';

  RETURN jsonb_build_object('claimed', to_jsonb(v_claimed), 'remaining', v_remaining);
END;
$$;

REVOKE ALL ON FUNCTION public.bluearc_claim_stock_items(text, integer, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bluearc_claim_stock_items(text, integer, uuid) TO service_role;

-- Atomic net-price checkout (calculates/accepts net discount before debiting)
CREATE OR REPLACE FUNCTION public.bluearc_checkout_v2(
  p_user_id uuid,
  p_product_id uuid,
  p_quantity integer,
  p_request_key uuid,
  p_discount_amount numeric DEFAULT 0,
  p_item_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_existing jsonb;
  v_product record;
  v_gross numeric(12,2);
  v_discount numeric(12,2);
  v_net numeric(12,2);
  v_balance numeric(12,2);
  v_order_id uuid;
  v_order_number text;
  v_created_at timestamptz;
BEGIN
  IF p_user_id IS NULL OR p_product_id IS NULL OR p_quantity IS NULL OR p_quantity <= 0 OR p_request_key IS NULL THEN
    RAISE EXCEPTION 'INVALID_CHECKOUT_INPUT';
  END IF;

  -- Idempotent return if same request_key was already processed
  SELECT jsonb_build_object(
    'id', o.id,
    'orderNumber', o.order_number,
    'status', o.status,
    'total', o.total,
    'paymentMethod', o.payment_method,
    'fulfillmentNote', o.fulfillment_note,
    'createdAt', o.created_at,
    'items', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('productId', i.product_id, 'title', i.title, 'quantity', i.quantity, 'unitPrice', i.unit_price))
      FROM bluearc.order_items i WHERE i.order_id = o.id
    ), '[]'::jsonb)
  ) INTO v_existing
  FROM bluearc.orders o
  WHERE o.user_id = p_user_id AND o.request_key = p_request_key
  LIMIT 1;

  IF v_existing IS NOT NULL THEN
    RETURN v_existing;
  END IF;

  SELECT id, title, price, stock_mode, stock_count, is_active
  INTO v_product
  FROM bluearc.products
  WHERE id = p_product_id
  FOR UPDATE;

  IF NOT FOUND OR NOT v_product.is_active THEN
    RAISE EXCEPTION 'PRODUCT_NOT_FOUND';
  END IF;

  IF v_product.stock_mode = 'tracked' AND v_product.stock_count < p_quantity THEN
    RAISE EXCEPTION 'OUT_OF_STOCK';
  END IF;

  v_gross := round(v_product.price * p_quantity, 2);
  v_discount := LEAST(v_gross, GREATEST(0, round(COALESCE(p_discount_amount, 0), 2)));
  v_net := GREATEST(0, round(v_gross - v_discount, 2));

  INSERT INTO bluearc.wallet_accounts (user_id) VALUES (p_user_id) ON CONFLICT (user_id) DO NOTHING;

  IF v_net > 0 THEN
    UPDATE bluearc.wallet_accounts
    SET balance = balance - v_net, updated_at = now()
    WHERE user_id = p_user_id AND balance >= v_net
    RETURNING balance INTO v_balance;

    IF v_balance IS NULL THEN
      RAISE EXCEPTION 'INSUFFICIENT_BALANCE';
    END IF;
  END IF;

  IF v_product.stock_mode = 'tracked' THEN
    UPDATE bluearc.products
    SET stock_count = stock_count - p_quantity, updated_at = now()
    WHERE id = p_product_id;
  END IF;

  v_order_id := gen_random_uuid();
  v_order_number := 'BA-' || upper(substr(replace(v_order_id::text, '-', ''), 1, 8));

  INSERT INTO bluearc.orders (id, order_number, user_id, total, status, payment_method, request_key, created_at)
  VALUES (v_order_id, v_order_number, p_user_id, v_net, 'paid', 'wallet', p_request_key, now())
  RETURNING created_at INTO v_created_at;

  INSERT INTO bluearc.order_items (order_id, product_id, title, quantity, unit_price, metadata)
  VALUES (
    v_order_id,
    p_product_id,
    v_product.title,
    p_quantity,
    v_product.price,
    COALESCE(p_item_metadata, '{}'::jsonb) || jsonb_build_object('grossTotal', v_gross, 'discountApplied', v_discount, 'netTotal', v_net)
  );

  IF v_net > 0 THEN
    INSERT INTO bluearc.wallet_ledger (user_id, direction, amount, reference_type, reference_id, idempotency_key, description)
    VALUES (
      p_user_id,
      'debit',
      v_net,
      'order',
      v_order_id::text,
      'order:debit:' || p_request_key::text,
      'ชำระค่าสินค้า ' || v_product.title || CASE WHEN v_discount > 0 THEN ' (หักส่วนลด ฿' || v_discount::text || ')' ELSE '' END
    );
  END IF;

  RETURN jsonb_build_object(
    'id', v_order_id,
    'orderNumber', v_order_number,
    'status', 'paid',
    'total', v_net,
    'grossTotal', v_gross,
    'discountApplied', v_discount,
    'paymentMethod', 'wallet',
    'fulfillmentNote', '',
    'createdAt', v_created_at,
    'items', jsonb_build_array(jsonb_build_object(
      'productId', p_product_id,
      'title', v_product.title,
      'quantity', p_quantity,
      'unitPrice', v_product.price
    ))
  );
END;
$$;

REVOKE ALL ON FUNCTION public.bluearc_checkout_v2(uuid, uuid, integer, uuid, numeric, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bluearc_checkout_v2(uuid, uuid, integer, uuid, numeric, jsonb) TO service_role;
