-- FIX: bluearc_wallet_adjust inserted into wallet_ledger without idempotency_key
-- (NOT NULL + UNIQUE) so every promo-code credit / mini-game debit / admin adjust
-- failed with "ระบบไม่สามารถบันทึกข้อมูลได้". Generate a unique key per adjustment.
CREATE OR REPLACE FUNCTION public.bluearc_wallet_adjust(
  p_user_id uuid,
  p_amount numeric,
  p_direction text,
  p_description text,
  p_ref_type text,
  p_ref_id text
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_balance numeric(12,2);
  v_ref_type text := COALESCE(nullif(trim(p_ref_type), ''), 'system');
  v_ref_id text := COALESCE(nullif(trim(p_ref_id), ''), gen_random_uuid()::text);
BEGIN
  IF p_user_id IS NULL OR p_amount IS NULL OR p_amount <= 0 OR p_amount <> round(p_amount, 2)
     OR p_direction NOT IN ('credit', 'debit') THEN
    RAISE EXCEPTION 'INVALID_WALLET_ADJUST';
  END IF;

  INSERT INTO bluearc.wallet_accounts (user_id) VALUES (p_user_id) ON CONFLICT (user_id) DO NOTHING;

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
    v_ref_type || ':' || p_direction || ':' || gen_random_uuid()::text,
    COALESCE(nullif(trim(p_description), ''), 'ปรับยอดกระเป๋าเงิน')
  );

  RETURN jsonb_build_object('balance', v_balance);
END;
$$;

REVOKE ALL ON FUNCTION public.bluearc_wallet_adjust(uuid, numeric, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bluearc_wallet_adjust(uuid, numeric, text, text, text, text) TO service_role;
