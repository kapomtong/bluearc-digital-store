-- Optional BlueArc v2 helper RPC for promo code wallet credits and mini-game wallet debits.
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
BEGIN
  IF p_user_id IS NULL OR p_amount IS NULL OR p_amount <= 0 OR p_direction NOT IN ('credit', 'debit') THEN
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

  INSERT INTO bluearc.wallet_ledger (user_id, direction, amount, description, reference_type, reference_id)
  VALUES (p_user_id, p_direction, p_amount, COALESCE(nullif(trim(p_description), ''), 'ปรับยอดกระเป๋าเงิน'), COALESCE(nullif(trim(p_ref_type), ''), 'system'), COALESCE(nullif(trim(p_ref_id), ''), gen_random_uuid()::text));

  RETURN jsonb_build_object('balance', v_balance);
END;
$$;

REVOKE ALL ON FUNCTION public.bluearc_wallet_adjust(uuid, numeric, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bluearc_wallet_adjust(uuid, numeric, text, text, text, text) TO service_role;
