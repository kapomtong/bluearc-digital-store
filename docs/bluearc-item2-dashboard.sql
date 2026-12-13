-- BlueArc item 2 — run this whole file in Supabase Dashboard SQL Editor.
BEGIN;
-- BlueArc item 2: move codes, stock and free spins out of store_settings.media.
-- Legacy JSON is intentionally retained as a rollback/fallback copy.
CREATE TABLE IF NOT EXISTS bluearc.promo_codes (
  id text PRIMARY KEY,
  code text NOT NULL UNIQUE,
  type text NOT NULL CHECK (type IN ('wallet_credit','discount_percent','discount_fixed','free_spin')),
  value numeric(12,2) NOT NULL DEFAULT 0,
  max_uses integer NOT NULL DEFAULT 0 CHECK (max_uses >= 0),
  used_count integer NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  per_user_limit integer NOT NULL DEFAULT 0 CHECK (per_user_limit >= 0),
  expires_at timestamptz,
  enabled boolean NOT NULL DEFAULT true,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS bluearc.promo_redemptions (
  id text PRIMARY KEY,
  code text NOT NULL,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  email text NOT NULL DEFAULT '',
  type text NOT NULL CHECK (type IN ('wallet_credit','discount_percent','discount_fixed','free_spin')),
  value numeric(12,2) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS promo_redemptions_code_user_idx ON bluearc.promo_redemptions(code, user_id);
CREATE TABLE IF NOT EXISTS bluearc.stock_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id text NOT NULL,
  secret text NOT NULL,
  position integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'available' CHECK (status IN ('available','reserved','delivered')),
  order_id uuid REFERENCES bluearc.orders(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS stock_items_product_status_idx ON bluearc.stock_items(product_id, status, position);
CREATE TABLE IF NOT EXISTS bluearc.free_spins (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  spins integer NOT NULL DEFAULT 0 CHECK (spins >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE bluearc.promo_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE bluearc.promo_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE bluearc.stock_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE bluearc.free_spins ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON bluearc.promo_codes, bluearc.promo_redemptions, bluearc.stock_items, bluearc.free_spins FROM PUBLIC, anon, authenticated, service_role;

-- One-time backfill. ON CONFLICT keeps this migration safe if a partial attempt exists.
INSERT INTO bluearc.promo_codes (id,code,type,value,max_uses,used_count,per_user_limit,expires_at,enabled,note,created_at)
SELECT COALESCE(NULLIF(x->>'id',''), gen_random_uuid()::text), upper(trim(x->>'code')), COALESCE(x->>'type','wallet_credit'),
  COALESCE((x->>'value')::numeric,0), COALESCE((x->>'maxUses')::integer,0), COALESCE((x->>'usedCount')::integer,0),
  COALESCE((x->>'perUserLimit')::integer,0), NULLIF(x->>'expiresAt','')::timestamptz, COALESCE((x->>'enabled')::boolean,true),
  COALESCE(x->>'note',''), COALESCE(NULLIF(x->>'createdAt','')::timestamptz,now())
FROM bluearc.store_settings s, LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(s.media_assets->'__codes')='array' THEN s.media_assets->'__codes' ELSE '[]'::jsonb END) x
WHERE s.id=1 AND COALESCE(NULLIF(trim(x->>'code'),''),'') <> '' ON CONFLICT (id) DO NOTHING;
INSERT INTO bluearc.promo_redemptions (id,code,user_id,email,type,value,created_at)
SELECT COALESCE(NULLIF(x->>'id',''), gen_random_uuid()::text), upper(trim(x->>'code')), NULLIF(x->>'userId','')::uuid,
  COALESCE(x->>'email',''), COALESCE(x->>'type','wallet_credit'), COALESCE((x->>'value')::numeric,0), COALESCE(NULLIF(x->>'createdAt','')::timestamptz,now())
FROM bluearc.store_settings s, LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(s.media_assets->'__codeRedemptions')='array' THEN s.media_assets->'__codeRedemptions' ELSE '[]'::jsonb END) x
WHERE s.id=1 ON CONFLICT (id) DO NOTHING;
INSERT INTO bluearc.stock_items (product_id,secret,position)
SELECT p.key, v.value, (v.ordinality-1)::integer
FROM bluearc.store_settings s, LATERAL jsonb_each(CASE WHEN jsonb_typeof(s.media_assets->'__stockPools')='object' THEN s.media_assets->'__stockPools' ELSE '{}'::jsonb END) p,
LATERAL jsonb_array_elements_text(CASE WHEN jsonb_typeof(p.value)='array' THEN p.value ELSE '[]'::jsonb END) WITH ORDINALITY v
WHERE s.id=1 ON CONFLICT DO NOTHING;
INSERT INTO bluearc.free_spins (user_id,spins)
SELECT k.key::uuid, GREATEST(0,(k.value)::integer)
FROM bluearc.store_settings s, LATERAL jsonb_each_text(CASE WHEN jsonb_typeof(s.media_assets->'__freeSpins')='object' THEN s.media_assets->'__freeSpins' ELSE '{}'::jsonb END) k
WHERE s.id=1 AND k.key ~* '^[0-9a-f-]{36}$' ON CONFLICT (user_id) DO UPDATE SET spins=EXCLUDED.spins,updated_at=now();

CREATE OR REPLACE FUNCTION public.bluearc_admin_get_settings()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object('truewalletPhone',s.truewallet_phone,'media',
    s.media_assets || jsonb_build_object(
      '__codes',COALESCE((SELECT jsonb_agg(to_jsonb(c) - 'created_at' || jsonb_build_object('maxUses',c.max_uses,'usedCount',c.used_count,'perUserLimit',c.per_user_limit,'expiresAt',c.expires_at,'createdAt',c.created_at) ORDER BY c.created_at DESC) FROM bluearc.promo_codes c),'[]'::jsonb),
      '__codeRedemptions',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',r.id,'code',r.code,'userId',r.user_id,'email',r.email,'type',r.type,'value',r.value,'createdAt',r.created_at) ORDER BY r.created_at DESC) FROM bluearc.promo_redemptions r),'[]'::jsonb),
      '__stockPools',COALESCE((SELECT jsonb_object_agg(t.product_id,t.items) FROM (SELECT product_id,jsonb_agg(secret ORDER BY position) items FROM bluearc.stock_items WHERE status='available' GROUP BY product_id) t),'{}'::jsonb),
      '__freeSpins',COALESCE((SELECT jsonb_object_agg(user_id::text,spins) FROM bluearc.free_spins WHERE spins>0),'{}'::jsonb)
    )) FROM bluearc.store_settings s WHERE s.id=1;
$$;

CREATE OR REPLACE FUNCTION public.bluearc_admin_save_settings(p_phone text, p_media jsonb, p_actor uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_phone text;
BEGIN
  v_phone := regexp_replace(COALESCE(p_phone,''),'[[:space:]-]','','g');
  IF v_phone <> '' AND v_phone !~ '^(0[0-9]{9}|\+66[0-9]{9})$' THEN RAISE EXCEPTION 'INVALID_PHONE'; END IF;
  IF p_media IS NOT NULL AND jsonb_typeof(p_media)<>'object' THEN RAISE EXCEPTION 'INVALID_MEDIA'; END IF;
  UPDATE bluearc.store_settings SET truewallet_phone=nullif(v_phone,''),media_assets=COALESCE(p_media,media_assets),updated_by=p_actor,updated_at=now() WHERE id=1;
  IF p_media ? '__codes' THEN
    DELETE FROM bluearc.promo_codes;
    INSERT INTO bluearc.promo_codes(id,code,type,value,max_uses,used_count,per_user_limit,expires_at,enabled,note,created_at)
    SELECT COALESCE(NULLIF(x->>'id',''),gen_random_uuid()::text),upper(trim(x->>'code')),COALESCE(x->>'type','wallet_credit'),COALESCE((x->>'value')::numeric,0),COALESCE((x->>'maxUses')::integer,0),COALESCE((x->>'usedCount')::integer,0),COALESCE((x->>'perUserLimit')::integer,0),NULLIF(x->>'expiresAt','')::timestamptz,COALESCE((x->>'enabled')::boolean,true),COALESCE(x->>'note',''),COALESCE(NULLIF(x->>'createdAt','')::timestamptz,now()) FROM jsonb_array_elements(p_media->'__codes') x WHERE trim(x->>'code')<>'';
  END IF;
  IF p_media ? '__codeRedemptions' THEN
    DELETE FROM bluearc.promo_redemptions;
    INSERT INTO bluearc.promo_redemptions(id,code,user_id,email,type,value,created_at)
    SELECT COALESCE(NULLIF(x->>'id',''),gen_random_uuid()::text),upper(trim(x->>'code')),NULLIF(x->>'userId','')::uuid,COALESCE(x->>'email',''),COALESCE(x->>'type','wallet_credit'),COALESCE((x->>'value')::numeric,0),COALESCE(NULLIF(x->>'createdAt','')::timestamptz,now()) FROM jsonb_array_elements(p_media->'__codeRedemptions') x;
  END IF;
  IF p_media ? '__stockPools' THEN
    DELETE FROM bluearc.stock_items;
    INSERT INTO bluearc.stock_items(product_id,secret,position)
    SELECT p.key,v.value,(v.ordinality-1)::integer FROM jsonb_each(p_media->'__stockPools') p,jsonb_array_elements_text(p.value) WITH ORDINALITY v;
  END IF;
  IF p_media ? '__freeSpins' THEN
    DELETE FROM bluearc.free_spins;
    INSERT INTO bluearc.free_spins(user_id,spins) SELECT k.key::uuid,GREATEST(0,k.value::integer) FROM jsonb_each_text(p_media->'__freeSpins') k WHERE k.key ~* '^[0-9a-f-]{36}$';
  END IF;
  INSERT INTO bluearc.admin_audit(actor_user_id,action,entity_type,details) VALUES(p_actor,'update','store_settings',jsonb_build_object('phoneConfigured',v_phone<>''));
  RETURN public.bluearc_admin_get_settings();
END;
$$;
COMMIT;
