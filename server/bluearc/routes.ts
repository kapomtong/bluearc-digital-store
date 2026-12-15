import { createHash, randomInt, randomUUID } from "node:crypto";
import type { Express, Request, Response } from "express";
import {
  assertCsrf,
  BlueArcHttpError,
  bootstrapUser,
  clearAuthSession,
  currentSupabaseUser,
  envDiagnostics,
  extractAccessToken,
  isBlueArcAdmin,
  getSupabaseUrl,
  supabaseAuthHeaders,
  issueCsrfToken,
  requireAdmin,
  requireUser,
  rpc,
  setAuthSession,
  signIn,
  signOut,
  adminUpdateSupabaseUser,
  signUp,
  type SupabaseUser,
} from "./supabase.js";
import {
  isUuid,
  hasAtMostTwoDecimalPlaces,
  isValidMediaPreset,
  MEDIA_PRESETS,
  normalizeTrueMoneyPhone,
  sanitizeProviderMessage,
  validateGiftLink,
  validateMediaDimensions,
} from "./validation.js";
import { submitTrueMoneyGift } from "./truemoney.js";
import { buildOtpGmailHtml, sendOtpEmailIfConfigured } from "./email-template.js";
import { createStoreSnapshot, executeConfirmedAiAction, rollbackToSnapshot, runAiAssistantChat } from "./ai-assistant.js";
import { checkRateLimit, hashEmailOtp, verifyEmailOtpHash } from "./security.js";
import {
  atomicClaimStockItems,
  atomicConsumeFreeSpin,
  atomicRedeemPromoCode,
  creditWalletSafe,
  debitWalletSafe,
  getAdminSettingsRaw,
  getAiConfig,
  getAiSnapshots,
  getCodeRedemptions,
  getCodes,
  getFreeSpinsMap,
  getNotificationConfig,
  getNotifications,
  getStockPools,
  formatEmailVerifyPerkSummary,
  getEmailOtps,
  getEmailVerifyPerk,
  getUserDiscounts,
  getFlashSaleConfig,
  getReferralConfig,
  getReferralsStore,
  getReviews,
  getTickets,
  getVerifiedEmails,
  getVipTiersConfig,
  type ReviewRecord,
  type SupportTicketRecord,
  notifyEvent,
  sanitizePublicMedia,
  saveAdminSettingsRaw,
  sendDiscordWebhook,
  type PromoCodeRecord,
  type PromoCodeType,
  type UserDiscountRecord,
} from "./store-features.js";

const API = "/api/bluearc";
const MEDIA_BUCKET = "bluearc-media";

type JsonObject = Record<string, unknown>;
type RouteHandler = (req: Request, res: Response) => Promise<void>;

function route(handler: RouteHandler) {
  return (req: Request, res: Response) => {
    void handler(req, res).catch((error: unknown) => {
      if (res.headersSent) return;
      const known = error instanceof BlueArcHttpError ? error : null;
      const status = known?.status || 500;
      res.status(status).json({
        error: known?.message || "เกิดข้อผิดพลาดในระบบ กรุณาลองใหม่ภายหลัง",
        ...(known?.code ? { code: known.code } : {}),
      });
    });
  };
}


async function rateLimit(req: Request, scope: string, max: number, windowMs: number, subjectKey?: string) {
  return checkRateLimit(req, scope, max, windowMs, subjectKey);
}

function secureRandomUnit() {
  return randomInt(0, 2 ** 48) / 2 ** 48;
}

function bodyObject(value: unknown): JsonObject {
  return value && typeof value === "object" && !Array.isArray(value) ? value as JsonObject : {};
}

function text(value: unknown, max = 500) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function userView(user: SupabaseUser) {
  return {
    id: user.id,
    email: user.email,
    displayName: user.user_metadata?.full_name || user.user_metadata?.name || "",
  };
}

async function currentUser(req: Request, res: Response) {
  return currentSupabaseUser(req, res);
}

async function signedInBlueArcUser(req: Request, res: Response) {
  const user = requireUser(await currentUser(req, res));
  await bootstrapUser(user);
  return user;
}

async function adminUser(req: Request, res: Response) {
  const user = requireAdmin(await currentUser(req, res));
  await bootstrapUser(user);
  return user;
}

function requireCsrf(req: Request) {
  if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) assertCsrf(req);
}

function authError(payload: JsonObject) {
  const code = text(payload.error_code || payload.code, 80).toLowerCase();
  const message = text(payload.msg || payload.message || payload.error_description, 300).toLowerCase();
  if (code.includes("email_not_confirmed") || message.includes("email not confirmed")) {
    return new BlueArcHttpError(403, "กรุณายืนยันอีเมลจากกล่องจดหมายก่อนเข้าสู่ระบบ", "EMAIL_NOT_CONFIRMED");
  }
  if (code.includes("user_already_exists") || message.includes("already registered")) {
    return new BlueArcHttpError(409, "อีเมลนี้มีบัญชีแล้ว กรุณาเข้าสู่ระบบแทน", "USER_EXISTS");
  }
  return new BlueArcHttpError(400, "อีเมลหรือรหัสผ่านไม่ถูกต้อง หรือไม่ผ่านเงื่อนไขของระบบ", "AUTH_FAILED");
}

function mapValidationError(error: unknown): never {
  if (error instanceof Error && error.message === "INVALID_GIFT_LINK") {
    throw new BlueArcHttpError(400, "กรุณาใช้ลิงก์ซอง TrueMoney Gift ที่ถูกต้องและเป็น HTTPS", "INVALID_GIFT_LINK");
  }
  if (error instanceof Error && error.message === "INVALID_PHONE") {
    throw new BlueArcHttpError(400, "กรุณาตั้งค่าเบอร์โทรศัพท์ TrueMoney ในหน้า Admin ก่อน", "INVALID_PHONE");
  }
  throw error;
}

function storageHeaders(key: string) {
  return supabaseAuthHeaders(key);
}

async function mediaStorageKey() {
  const key = (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || "").trim();
  if (!key) throw new BlueArcHttpError(503, "ระบบฐานข้อมูลและคลังภาพยังตั้งค่าไม่ครบ");
  const supabaseUrl = getSupabaseUrl();
  const bucketUrl = `${supabaseUrl}/storage/v1/bucket/${MEDIA_BUCKET}`;
  let response: globalThis.Response;
  try {
    response = await fetch(bucketUrl, { headers: storageHeaders(key), signal: AbortSignal.timeout(10000) });
  } catch {
    throw new BlueArcHttpError(503, "เชื่อมต่อคลังภาพไม่สำเร็จ");
  }
  if (response.ok) return { key, supabaseUrl };
  if (response.status !== 404) throw new BlueArcHttpError(503, "ตรวจสอบคลังภาพไม่สำเร็จ");
  const created = await fetch(`${supabaseUrl}/storage/v1/bucket`, {
    method: "POST",
    headers: { ...storageHeaders(key), "Content-Type": "application/json" },
    body: JSON.stringify({ id: MEDIA_BUCKET, name: MEDIA_BUCKET, public: true, file_size_limit: 3145728, allowed_mime_types: ["image/webp"] }),
    signal: AbortSignal.timeout(10000),
  }).catch(() => null);
  if (!created || (!created.ok && created.status !== 409)) throw new BlueArcHttpError(503, "สร้างคลังภาพ BlueArc ไม่สำเร็จ");
  return { key, supabaseUrl };
}

function validMediaSlot(slot: string, preset: string) {
  if (!/^[a-z0-9_-]{2,80}$/.test(slot)) return false;
  if (preset === "product") return slot.startsWith("product-");
  if (preset === "category_banner") return slot.startsWith("category-");
  return slot === preset;
}

async function handleMediaUpload(req: Request, res: Response) {
  requireCsrf(req);
  const user = await adminUser(req, res);
  const body = bodyObject(req.body);
  const preset = body.preset;
  const slot = text(body.slot, 80);
  const dataUrl = text(body.dataUrl, 3_900_000);
  if (!isValidMediaPreset(preset) || !validMediaSlot(slot, preset)) {
    throw new BlueArcHttpError(400, "ตำแหน่งภาพหรืออัตราส่วนไม่ถูกต้อง");
  }
  const dimensions = body.dimensions && typeof body.dimensions === "object" ? body.dimensions as JsonObject : {};
  const width = Number(dimensions.width);
  const height = Number(dimensions.height);
  if (!validateMediaDimensions(preset, width, height)) throw new BlueArcHttpError(400, "ขนาดภาพไม่ตรงกับอัตราส่วนที่เลือก");
  const match = dataUrl.match(/^data:image\/webp;base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!match) throw new BlueArcHttpError(400, "รับเฉพาะภาพ WebP ที่ครอปแล้วเท่านั้น");
  const bytes = Buffer.from(match[1], "base64");
  if (!bytes.length || bytes.length > 2.8 * 1024 * 1024 || bytes.toString("ascii", 0, 4) !== "RIFF" || bytes.toString("ascii", 8, 12) !== "WEBP") {
    throw new BlueArcHttpError(400, "ไฟล์ภาพไม่ถูกต้องหรือมีขนาดเกิน 2.8 MB");
  }

  const { key, supabaseUrl } = await mediaStorageKey();
  const objectKey = `bluearc/${slot}/${randomUUID()}.webp`;
  const encodedPath = objectKey.split("/").map(encodeURIComponent).join("/");
  const uploaded = await fetch(`${supabaseUrl}/storage/v1/object/${MEDIA_BUCKET}/${encodedPath}`, {
    method: "POST",
    headers: { ...storageHeaders(key), "Content-Type": "image/webp", "x-upsert": "false" },
    body: bytes,
    signal: AbortSignal.timeout(20000),
  }).catch(() => null);
  if (!uploaded?.ok) throw new BlueArcHttpError(502, "อัปโหลดภาพไปยัง Supabase Storage ไม่สำเร็จ");
  const publicUrl = `${supabaseUrl}/storage/v1/object/public/${MEDIA_BUCKET}/${encodedPath}`;
  const crop = body.crop && typeof body.crop === "object" ? body.crop as JsonObject : {};
  const asset = await rpc("bluearc_admin_save_asset", {
    p_slot: slot,
    p_object_key: objectKey,
    p_public_url: publicUrl,
    p_aspect_ratio: MEDIA_PRESETS[preset].ratio,
    p_width: width,
    p_height: height,
    p_crop: crop,
    p_actor: user.id,
  });
  res.status(201).json({ asset });
}

export function registerBlueArcRoutes(app: Express) {
  app.get(`${API}/health`, (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({ ok: true, env: envDiagnostics() });
  });

  app.get(`${API}/auth/csrf`, route(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({ csrfToken: issueCsrfToken(req, res) });
  }));

  app.post(`${API}/auth/signup`, route(async (req, res) => {
    await rateLimit(req, "signup", 5, 60000);
    requireCsrf(req);
    const body = bodyObject(req.body);
    const email = text(body.email, 254).toLowerCase();
    const password = typeof body.password === "string" ? body.password : "";
    const displayName = text(body.displayName, 80);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8 || password.length > 128) {
      throw new BlueArcHttpError(400, "กรอกอีเมลให้ถูกต้องและตั้งรหัสผ่านอย่างน้อย 8 ตัวอักษร");
    }
    const { response, payload } = await signUp(email, password, displayName);
    if (!response.ok) throw authError(payload);
    const session = payload as { access_token?: string; refresh_token?: string; expires_in?: number; user?: SupabaseUser };
    if (session.access_token && session.refresh_token) {
      setAuthSession(req, res, session);
      if (session.user) await bootstrapUser(session.user);
      res.status(201).json({ user: session.user ? userView(session.user) : null, confirmationRequired: false });
    } else {
      res.status(202).json({ user: null, confirmationRequired: true, message: "ส่งลิงก์ยืนยันอีเมลแล้ว กรุณายืนยันก่อนเข้าสู่ระบบ" });
    }
  }));

  app.post(`${API}/auth/login`, route(async (req, res) => {
    await rateLimit(req, "login", 10, 60000);
    requireCsrf(req);
    const body = bodyObject(req.body);
    const email = text(body.email, 254).toLowerCase();
    const password = typeof body.password === "string" ? body.password : "";
    const { response, payload } = await signIn(email, password);
    if (!response.ok) throw authError(payload);
    const session = payload as { access_token?: string; refresh_token?: string; expires_in?: number; user?: SupabaseUser };
    if (!session.access_token || !session.refresh_token || !session.user) throw new BlueArcHttpError(401, "เข้าสู่ระบบไม่สำเร็จ");
    setAuthSession(req, res, session);
    await bootstrapUser(session.user);
    res.json({ user: userView(session.user), isAdmin: isBlueArcAdmin(session.user) });
  }));

  app.get(`${API}/auth/me`, route(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const user = await currentUser(req, res);
    if (!user) return void res.json({ user: null, isAdmin: false, personalDiscount: null, emailVerified: false, emailVerifyPerk: null, vipStatus: null });
    await bootstrapUser(user);
    const [settings, userOrders] = await Promise.all([
      getAdminSettingsRaw().catch(() => ({ truewalletPhone: null, media: {} })),
      rpc<Array<{ total?: number; status?: string }>>("bluearc_user_orders", { p_user_id: user.id }).catch(() => []),
    ]);
    const totalSpent = (Array.isArray(userOrders) ? userOrders : [])
      .filter((o) => !["cancelled", "failed", "refunded"].includes(String(o.status || "")))
      .reduce((s, o) => s + Number(o.total ?? 0), 0);
    const vipCfg = getVipTiersConfig(settings.media);
    let currentTier = null;
    let nextTier = null;
    if (vipCfg.enabled) {
      for (const t of vipCfg.tiers) {
        if (totalSpent >= t.minSpend) currentTier = t;
        else if (!nextTier) nextTier = t;
      }
    }
    const manualVip = getUserDiscounts(settings.media)[user.id];
    const manualPct = manualVip && manualVip.enabled ? manualVip.percent : 0;
    const tierPct = currentTier ? currentTier.discountPercent : 0;
    const bestPct = Math.max(manualPct, tierPct);
    const personalDiscount = bestPct > 0
      ? { percent: bestPct, note: manualPct >= tierPct ? (manualVip?.note || "") : `สิทธิพิเศษระดับ ${currentTier?.name}` }
      : null;

    const progressPercent = nextTier
      ? Math.min(100, Math.round(((totalSpent - (currentTier?.minSpend || 0)) / Math.max(1, nextTier.minSpend - (currentTier?.minSpend || 0))) * 100))
      : 100;

    const verifiedMap = getVerifiedEmails(settings.media);
    const emailVerified = Boolean(verifiedMap[user.id]?.email?.toLowerCase() === user.email.toLowerCase());
    const perk = getEmailVerifyPerk(settings.media);
    res.json({
      user: userView(user),
      isAdmin: isBlueArcAdmin(user),
      personalDiscount,
      emailVerified,
      emailVerifyPerk: { ...perk, summary: formatEmailVerifyPerkSummary(perk) },
      vipStatus: {
        enabled: vipCfg.enabled,
        totalSpent: Math.round(totalSpent * 100) / 100,
        currentTier,
        nextTier,
        progressPercent,
        tiers: vipCfg.tiers,
      },
    });
  }));

  app.patch(`${API}/auth/profile`, route(async (req, res) => {
    requireCsrf(req);
    const user = await signedInBlueArcUser(req, res);
    const body = bodyObject(req.body);
    const nextDisplayName = body.displayName !== undefined ? text(body.displayName, 80) : (user.user_metadata?.full_name as string || user.user_metadata?.name as string || "");
    const nextEmail = body.email !== undefined ? text(body.email, 254).toLowerCase() : user.email;
    const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
    const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";

    if (newPassword) {
      if (!currentPassword) {
        throw new BlueArcHttpError(400, "กรุณากรอกรหัสผ่านเดิมเพื่อยืนยันตัวตนก่อนเปลี่ยนรหัสผ่าน");
      }
      if (newPassword.length < 6) {
        throw new BlueArcHttpError(400, "รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร");
      }
      const verifyRes = await signIn(user.email, currentPassword).catch(() => null);
      if (!verifyRes || !verifyRes.ok) {
        throw new BlueArcHttpError(400, "รหัสผ่านเดิมไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง");
      }
    }
    if (!nextEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
      throw new BlueArcHttpError(400, "รูปแบบอีเมลไม่ถูกต้อง");
    }

    const authAttrs: { email?: string; password?: string; user_metadata?: Record<string, unknown> } = {};
    if (nextEmail !== user.email.toLowerCase()) authAttrs.email = nextEmail;
    if (newPassword) authAttrs.password = newPassword;
    if (body.displayName !== undefined) authAttrs.user_metadata = { full_name: nextDisplayName, name: nextDisplayName };

    if (Object.keys(authAttrs).length > 0) {
      await adminUpdateSupabaseUser(user.id, authAttrs);
    }
    await rpc("bluearc_user_bootstrap", {
      p_user_id: user.id,
      p_email: nextEmail,
      p_display_name: nextDisplayName || null,
    });
    res.json({
      user: {
        id: user.id,
        email: nextEmail,
        displayName: nextDisplayName || null,
      },
    });
  }));

  app.post(`${API}/auth/logout`, route(async (req, res) => {
    requireCsrf(req);
    await signOut(extractAccessToken(req));
    clearAuthSession(req, res);
    res.json({ ok: true });
  }));

  app.get(`${API}/catalog`, route(async (_req, res) => {
    res.setHeader("Cache-Control", "public, max-age=15, s-maxage=60, stale-while-revalidate=300");
    const data = await rpc<{ categories?: unknown[]; products?: unknown[]; media?: unknown }>("bluearc_public_catalog");
    res.json({
      categories: data?.categories ?? [],
      products: data?.products ?? [],
      media: sanitizePublicMedia(data?.media),
    });
  }));

  app.get(`${API}/wallet`, route(async (req, res) => {
    const user = await signedInBlueArcUser(req, res);
    res.setHeader("Cache-Control", "no-store");
    res.json(await rpc("bluearc_user_wallet", { p_user_id: user.id }));
  }));

  app.get(`${API}/orders`, route(async (req, res) => {
    const user = await signedInBlueArcUser(req, res);
    res.setHeader("Cache-Control", "no-store");
    res.json(await rpc("bluearc_user_orders", { p_user_id: user.id }));
  }));

  app.post(`${API}/orders/checkout`, route(async (req, res) => {
    await rateLimit(req, "checkout", 20, 60000);
    requireCsrf(req);
    const user = await signedInBlueArcUser(req, res);
    const body = bodyObject(req.body);
    const productId = body.productId;
    const requestKey = body.requestKey;
    const quantity = Number(body.quantity);
    const promoCodeInput = text(body.promoCode, 60).toUpperCase();
    if (!isUuid(productId) || !isUuid(requestKey) || !Number.isInteger(quantity) || quantity <= 0) {
      throw new BlueArcHttpError(400, "ข้อมูลคำสั่งซื้อไม่ถูกต้อง");
    }

    const settings = await getAdminSettingsRaw();
    let workingMedia = { ...settings.media };

    let matchedCode: PromoCodeRecord | null = null;
    if (promoCodeInput) {
      const codes = getCodes(workingMedia);
      const redemptions = getCodeRedemptions(workingMedia);
      const found = codes.find((c) => c.code.toUpperCase() === promoCodeInput);
      if (!found || !found.enabled) throw new BlueArcHttpError(400, "โค้ดส่วนลดไม่ถูกต้องหรือถูกปิดใช้งานแล้ว");
      if (found.type !== "discount_percent" && found.type !== "discount_fixed") {
        throw new BlueArcHttpError(400, "โค้ดนี้ไม่สามารถใช้เป็นส่วนลดในหน้าชำระเงินได้");
      }
      if (found.expiresAt && new Date(found.expiresAt).getTime() < Date.now()) {
        throw new BlueArcHttpError(400, "โค้ดส่วนลดนี้หมดอายุแล้ว");
      }
      if (found.maxUses > 0 && found.usedCount >= found.maxUses) {
        throw new BlueArcHttpError(400, "โค้ดส่วนลดนี้ถูกใช้ครบสิทธิ์แล้ว");
      }
      const userCount = redemptions.filter((r) => r.code.toUpperCase() === promoCodeInput && r.userId === user.id).length;
      if (found.perUserLimit > 0 && userCount >= found.perUserLimit) {
        throw new BlueArcHttpError(409, "บัญชีนี้ใช้โค้ดส่วนลดนี้ครบสิทธิ์แล้ว");
      }
      matchedCode = found;
    }

    // Pre-calculate gross total and eligible discounts BEFORE debiting
    const catalogData = await rpc<{ products?: Array<{ id: string; price: number }> }>("bluearc_public_catalog").catch(() => ({ products: [] }));
    const targetProduct = (catalogData?.products || []).find((pr) => pr.id === productId);
    const estimatedGross = targetProduct ? Math.round(Number(targetProduct.price) * quantity * 100) / 100 : 0;

    let promoDiscount = 0;
    if (matchedCode && estimatedGross > 0) {
      const rawDiscount = matchedCode.type === "discount_percent"
        ? (estimatedGross * matchedCode.value) / 100
        : matchedCode.value;
      promoDiscount = Math.min(estimatedGross, Math.max(0, Math.round(rawDiscount * 100) / 100));
    }

    const vipRec = getUserDiscounts(workingMedia)[user.id];
    const manualPct = vipRec && vipRec.enabled ? vipRec.percent : 0;
    const vipCfg = getVipTiersConfig(workingMedia);
    let tierPct = 0;
    if (vipCfg.enabled) {
      const userOrders = await rpc<Array<{ total?: number; status?: string }>>("bluearc_user_orders", { p_user_id: user.id }).catch(() => []);
      const totalSpent = (Array.isArray(userOrders) ? userOrders : [])
        .filter((o) => !["cancelled", "failed", "refunded"].includes(String(o.status || "")))
        .reduce((sum, o) => sum + Number(o.total ?? 0), 0);
      for (const t of vipCfg.tiers) {
        if (totalSpent >= t.minSpend) tierPct = Math.max(tierPct, t.discountPercent);
      }
    }
    const flashCfg = getFlashSaleConfig(workingMedia);
    const flashActive = flashCfg.enabled && (!flashCfg.endsAt || new Date(flashCfg.endsAt).getTime() > Date.now());
    const flashItem = flashActive ? flashCfg.items.find((it) => it.productId === productId) : undefined;
    const flashPct = flashItem ? flashItem.discountPercent : 0;
    const effectivePct = Math.max(manualPct, tierPct, flashPct);

    let vipDiscount = 0;
    if (effectivePct > 0 && estimatedGross > 0) {
      const remainingPayable = Math.max(0, estimatedGross - promoDiscount);
      vipDiscount = Math.min(remainingPayable, Math.round(((estimatedGross * effectivePct) / 100) * 100) / 100);
    }
    const totalDiscount = Math.round((promoDiscount + vipDiscount) * 100) / 100;

    const metadata = {
      targetAccount: text(body.targetAccount, 100),
      targetServer: text(body.targetServer, 100),
      ...(matchedCode ? { promoCode: matchedCode.code } : {}),
    };

    let order: { id: string; orderNumber: string; status: string; total: number; paymentMethod?: string; fulfillmentNote?: string; createdAt: string; items: { productId?: string; title: string; quantity: number; unitPrice: number }[] };
    let usedV2NetCheckout = false;

    try {
      order = await rpc<typeof order>("bluearc_checkout_v2", {
        p_user_id: user.id,
        p_product_id: productId,
        p_quantity: quantity,
        p_request_key: requestKey,
        p_discount_amount: totalDiscount,
        p_item_metadata: metadata,
      });
      usedV2NetCheckout = true;
    } catch (err) {
      if (!(err instanceof BlueArcHttpError) || err.code !== "SUPABASE_RPC_MISSING") {
        throw err;
      }
      // Legacy fallback if bluearc_checkout_v2 migration hasn't been applied yet
      order = await rpc<typeof order>("bluearc_checkout", {
        p_user_id: user.id,
        p_product_id: productId,
        p_quantity: quantity,
        p_request_key: requestKey,
        p_item_metadata: metadata,
      });
      if (promoDiscount > 0) {
        await creditWalletSafe(
          user.id,
          promoDiscount,
          `คืนเงินส่วนลดจากโค้ด ${matchedCode!.code}`,
          "promo_discount",
          order.id,
          `promo_discount:${order.id}`,
        );
      }
      if (vipDiscount > 0) {
        const label = flashPct === effectivePct ? `คืนเงิน Flash Sale ${flashPct}%` : `คืนเงินส่วนลด VIP ${effectivePct}%`;
        await creditWalletSafe(
          user.id,
          vipDiscount,
          label,
          "vip_discount",
          order.id,
          `vip_discount:${order.id}`,
        );
      }
    }

    if (matchedCode) {
      const codes = getCodes(workingMedia).map((c) => c.id === matchedCode!.id ? { ...c, usedCount: c.usedCount + 1 } : c);
      const redemptions = [
        { id: randomUUID(), code: matchedCode.code, userId: user.id, email: user.email, type: matchedCode.type, value: promoDiscount, createdAt: new Date().toISOString() },
        ...getCodeRedemptions(workingMedia),
      ].slice(0, 300);
      workingMedia = { ...workingMedia, __codes: codes, __codeRedemptions: redemptions };
    }

    const refCfg = getReferralConfig(workingMedia);
    const refStore = getReferralsStore(workingMedia);
    const referrerId = refStore.referredBy[user.id];
    if (refCfg.enabled && refCfg.commissionPercent > 0 && referrerId && referrerId !== user.id) {
      const commission = Math.round(((order.total * refCfg.commissionPercent) / 100) * 100) / 100;
      if (commission > 0) {
        try {
          await creditWalletSafe(
            referrerId,
            commission,
            `ค่าคอมมิชชันแนะนำเพื่อน (${refCfg.commissionPercent}%)`,
            "referral_commission",
            order.id,
            `referral_commission:${order.id}`,
          );
          const prevStats = refStore.stats[referrerId] || { count: 0, totalEarned: 0 };
          refStore.stats[referrerId] = { count: prevStats.count, totalEarned: Math.round((prevStats.totalEarned + commission) * 100) / 100 };
          workingMedia = { ...workingMedia, __referrals: refStore };
        } catch (err) {
          console.error("[checkout] Referral commission failed:", err instanceof Error ? err.message : err);
        }
      }
    }

    // Atomic stock claiming using FOR UPDATE SKIP LOCKED
    let deliveredLines: string[] = [];
    let remainingStock = 0;
    let claimedAtomically = false;
    try {
      const claimRes = await atomicClaimStockItems(productId, quantity, order.id);
      if (Array.isArray(claimRes?.claimed) && claimRes.claimed.length === quantity) {
        deliveredLines = claimRes.claimed;
        remainingStock = Number(claimRes.remaining ?? 0);
        claimedAtomically = true;
      }
    } catch (err) {
      if (err instanceof BlueArcHttpError && err.code === "SUPABASE_RPC_MISSING") {
        const pools = getStockPools(workingMedia);
        const productPool = pools[productId] || [];
        if (productPool.length >= quantity) {
          deliveredLines = productPool.slice(0, quantity);
          const remaining = productPool.slice(quantity);
          remainingStock = remaining.length;
          workingMedia = { ...workingMedia, __stockPools: { ...pools, [productId]: remaining } };
        }
      } else {
        console.error("[checkout] Atomic stock claim failed:", err instanceof Error ? err.message : err);
      }
    }

    if (deliveredLines.length > 0) {
      const note = deliveredLines.join("\n");
      await rpc("bluearc_admin_update_order", {
        p_id: order.id,
        p_status: "completed",
        p_note: note,
        p_actor: user.id,
      });
      order = { ...order, status: "completed", fulfillmentNote: note };
      if (remainingStock <= 3) {
        workingMedia = await notifyEvent(settings.truewalletPhone, workingMedia, user.id, {
          category: "stock",
          title: "สต็อกสินค้าเหลือน้อย",
          detail: `สินค้า ${order.items?.[0]?.title || productId} เหลือในคลัง ${remainingStock} ชิ้น`,
          color: 0xf59e0b,
        });
      }
    }

    if (claimedAtomically) {
      const { __stockPools: _ignore, ...restMedia } = workingMedia;
      workingMedia = restMedia;
    }

    await notifyEvent(settings.truewalletPhone, workingMedia, user.id, {
      category: "order",
      title: deliveredLines.length > 0 ? "คำสั่งซื้อใหม่ (ส่งมอบอัตโนมัติ)" : "คำสั่งซื้อใหม่ (รอแอดมินส่งมอบ)",
      detail: `เลขออเดอร์ ${order.orderNumber} · ลูกค้า ${user.email} · ยอด ฿${order.total.toFixed(2)}${totalDiscount > 0 ? ` (ส่วนลด ฿${totalDiscount.toFixed(2)})` : ""}`,
      color: deliveredLines.length > 0 ? 0x16a34a : 0x168ce0,
    });

    res.status(201).json({
      order,
      discountApplied: totalDiscount,
      discountCashback: usedV2NetCheckout ? 0 : totalDiscount,
      vipDiscount,
      netCheckout: usedV2NetCheckout,
    });
  }));

  app.post(`${API}/wallet/truewallet`, route(async (req, res) => {
    await rateLimit(req, "topup", 10, 60000);
    requireCsrf(req);
    const user = await signedInBlueArcUser(req, res);
    const apiKey = process.env.TRUEMONEY_GIFT_API_KEY;
    if (!apiKey) throw new BlueArcHttpError(503, "ระบบเติมเงิน TrueMoney ยังตั้งค่า API ฝั่งเซิร์ฟเวอร์ไม่ครบ");
    const body = bodyObject(req.body);
    const requestKey = body.requestKey;
    if (!isUuid(requestKey)) throw new BlueArcHttpError(400, "กรุณาลองส่งรายการใหม่อีกครั้ง");
    let giftLink: string;
    try { giftLink = validateGiftLink(body.giftLink); } catch (error) { mapValidationError(error); }

    const settings = await rpc<{ truewalletPhone?: string | null }>("bluearc_admin_get_settings");
    let phone: string;
    try { phone = normalizeTrueMoneyPhone(settings.truewalletPhone); } catch (error) { mapValidationError(error); }
    if (!phone) throw new BlueArcHttpError(409, "ร้านยังไม่ได้ตั้งค่าเบอร์รับซอง TrueMoney กรุณาติดต่อผู้ดูแล");

    const giftHash = createHash("sha256").update(giftLink).digest("hex");
    const attempt = await rpc<{ id: string; status: string; reused: boolean; amount?: number | null; message?: string | null }>("bluearc_topup_start", {
      p_user_id: user.id,
      p_request_key: requestKey,
      p_gift_link_hash: giftHash,
    });
    if (attempt.status === "success") {
      return void res.json({ status: "success", amount: attempt.amount, reused: true });
    }
    if (attempt.status === "error") {
      return void res.status(422).json({ status: "error", error: attempt.message || "รายการก่อนหน้านี้ไม่สำเร็จ" });
    }
    if (attempt.reused) {
      if (attempt.status === "processing" && Number.isFinite(Number(attempt.amount)) && Number(attempt.amount) > 0) {
        try {
          const result = await rpc<{ amount: number; balance: number }>("bluearc_topup_finish", {
            p_topup_id: attempt.id,
            p_amount: attempt.amount,
            p_message: attempt.message || null,
          });
          return void res.json({ status: "success", amount: result.amount, balance: result.balance, reused: true });
        } catch {
          return void res.status(202).json({ status: "processing", amount: attempt.amount, message: "ยืนยันยอดแล้วแต่ระบบกำลังบันทึก Wallet จะไม่ส่งคำขอซ้ำ" });
        }
      }
      if (attempt.status === "unknown") {
        return void res.status(202).json({ status: "unknown", message: "ยังยืนยันผลจากผู้ให้บริการไม่ได้ กรุณาติดต่อผู้ดูแลก่อนส่งซองเดิมซ้ำ" });
      }
      return void res.status(202).json({ status: "processing", message: "รายการนี้กำลังตรวจสอบอยู่ ระบบจะไม่ส่งซ้ำเพื่อป้องกันการใช้ซองซ้ำ" });
    }

    let providerPayload: JsonObject;
    try {
      const response = await submitTrueMoneyGift({ keyapi: apiKey, phone, gift_link: giftLink });
      providerPayload = bodyObject(await response.json());
      if (!response.ok && providerPayload.status !== "error") throw new Error("PROVIDER_UNCERTAIN");
    } catch {
      await rpc("bluearc_topup_fail", { p_topup_id: attempt.id, p_status: "unknown", p_message: "ผู้ให้บริการยังไม่ยืนยันผล ระบบจะไม่ส่งคำขอซ้ำอัตโนมัติ" }).catch(() => undefined);
      return void res.status(202).json({ status: "unknown", message: "ยังยืนยันผลจากผู้ให้บริการไม่ได้ ระบบจึงไม่เพิ่มเครดิตและไม่ส่งซองซ้ำอัตโนมัติ กรุณาติดต่อผู้ดูแล" });
    }

    if (providerPayload.status === "error") {
      const message = sanitizeProviderMessage(providerPayload.message, [apiKey, phone, giftLink]);
      await rpc("bluearc_topup_fail", { p_topup_id: attempt.id, p_status: "error", p_message: message });
      return void res.status(422).json({ status: "error", error: message });
    }
    const amount = Number(providerPayload.amount);
    if (providerPayload.status !== "success" || !Number.isFinite(amount) || amount <= 0 || amount > 1000000) {
      await rpc("bluearc_topup_fail", { p_topup_id: attempt.id, p_status: "unknown", p_message: "ผู้ให้บริการตอบกลับในรูปแบบที่ยืนยันยอดไม่ได้" }).catch(() => undefined);
      return void res.status(202).json({ status: "unknown", message: "ผู้ให้บริการตอบกลับไม่ชัดเจน ระบบจึงยังไม่เพิ่มเครดิตและไม่ส่งคำขอซ้ำ กรุณาติดต่อผู้ดูแล" });
    }
    const safeMessage = sanitizeProviderMessage(providerPayload.message, [apiKey, phone, giftLink]);
    if (!hasAtMostTwoDecimalPlaces(amount)) {
      await rpc("bluearc_topup_fail", { p_topup_id: attempt.id, p_status: "unknown", p_message: "ผู้ให้บริการยืนยันยอดที่มีทศนิยมเกิน 2 ตำแหน่ง ต้องตรวจสอบยอดจากประวัติผู้ให้บริการก่อนบันทึก" }).catch(() => undefined);
      return void res.status(202).json({ status: "unknown", message: "ยอดจากผู้ให้บริการมีทศนิยมเกิน 2 ตำแหน่ง จึงยังไม่เพิ่มเครดิต กรุณาติดต่อผู้ดูแลเพื่อตรวจสอบยอด" });
    }
    let finished: { amount: number; balance: number } | null = null;
    for (let attemptNumber = 0; attemptNumber < 2 && !finished; attemptNumber += 1) {
      try {
        await rpc("bluearc_topup_record_success", { p_topup_id: attempt.id, p_amount: amount, p_message: safeMessage });
        finished = await rpc<{ amount: number; balance: number }>("bluearc_topup_finish", {
          p_topup_id: attempt.id,
          p_amount: amount,
          p_message: safeMessage,
        });
      } catch {
        // Provider already confirmed; retry only idempotent database RPCs, never the provider call.
      }
    }
    if (finished) {
      const latestSettings = await getAdminSettingsRaw().catch(() => null);
      if (latestSettings) {
        void notifyEvent(latestSettings.truewalletPhone, latestSettings.media, user.id, {
          category: "topup",
          title: "เติมเงิน TrueMoney สำเร็จ",
          detail: `ลูกค้า ${user.email} เติมเงิน ฿${Number(finished.amount).toFixed(2)}`,
          color: 0x16a34a,
        });
      }
      res.json({ status: "success", amount: finished.amount, balance: finished.balance });
    } else {
      res.status(202).json({ status: "processing", amount, message: "ผู้ให้บริการยืนยันยอดแล้ว ระบบกำลังบันทึก Wallet และจะไม่ส่งคำขอซ้ำ" });
    }
  }));

  app.get(`${API}/admin/summary`, route(async (req, res) => {
    await adminUser(req, res);
    res.json(await rpc("bluearc_admin_summary"));
  }));
  app.get(`${API}/admin/products`, route(async (req, res) => {
    await adminUser(req, res);
    res.json(await rpc("bluearc_admin_products"));
  }));
  app.post(`${API}/admin/products`, route(async (req, res) => {
    requireCsrf(req);
    const user = await adminUser(req, res);
    res.status(201).json(await rpc("bluearc_admin_save_product", { p_product: bodyObject(req.body), p_actor: user.id }));
  }));
  app.delete(`${API}/admin/products/:id`, route(async (req, res) => {
    requireCsrf(req);
    const user = await adminUser(req, res);
    if (!isUuid(req.params.id)) throw new BlueArcHttpError(400, "รหัสสินค้าไม่ถูกต้อง");
    res.json(await rpc("bluearc_admin_delete_product", { p_id: req.params.id, p_actor: user.id }));
  }));
  app.get(`${API}/admin/categories`, route(async (req, res) => {
    await adminUser(req, res);
    res.json(await rpc("bluearc_admin_categories"));
  }));
  app.post(`${API}/admin/categories`, route(async (req, res) => {
    requireCsrf(req);
    const user = await adminUser(req, res);
    res.status(201).json(await rpc("bluearc_admin_save_category", { p_category: bodyObject(req.body), p_actor: user.id }));
  }));
  app.delete(`${API}/admin/categories/:id`, route(async (req, res) => {
    requireCsrf(req);
    const user = await adminUser(req, res);
    if (!isUuid(req.params.id)) throw new BlueArcHttpError(400, "รหัสหมวดหมู่ไม่ถูกต้อง");
    res.json(await rpc("bluearc_admin_delete_category", { p_id: req.params.id, p_actor: user.id }));
  }));
  app.get(`${API}/admin/settings`, route(async (req, res) => {
    await adminUser(req, res);
    res.json(await rpc("bluearc_admin_get_settings"));
  }));
  app.put(`${API}/admin/settings`, route(async (req, res) => {
    requireCsrf(req);
    const user = await adminUser(req, res);
    const body = bodyObject(req.body);
    const incomingMedia = body.media && typeof body.media === "object" && !Array.isArray(body.media) ? body.media : {};
    const current = await getAdminSettingsRaw();
    const mergedMedia: Record<string, unknown> = { ...current.media, ...incomingMedia };
    for (const privKey of ["__stockPools", "__codes", "__codeRedemptions", "__freeSpins", "__notifications", "__notificationConfig", "__userDiscounts", "__emailVerifyPerk", "__emailOtps", "__verifiedEmails", "__aiSnapshots", "__aiConfig", "__vipTiersConfig", "__flashSale", "__referralConfig", "__referrals", "__tickets", "__reviews"]) {
      if (current.media[privKey] !== undefined) mergedMedia[privKey] = current.media[privKey];
    }
    res.json(await saveAdminSettingsRaw(text(body.truewalletPhone, 24), mergedMedia, user.id));
  }));
  app.post(`${API}/admin/assets`, route(handleMediaUpload));
  app.get(`${API}/admin/orders`, route(async (req, res) => {
    await adminUser(req, res);
    res.json(await rpc("bluearc_admin_orders"));
  }));
  app.patch(`${API}/admin/orders/:id`, route(async (req, res) => {
    requireCsrf(req);
    const user = await adminUser(req, res);
    if (!isUuid(req.params.id)) throw new BlueArcHttpError(400, "รหัสออเดอร์ไม่ถูกต้อง");
    const body = bodyObject(req.body);
    res.json(await rpc("bluearc_admin_update_order", {
      p_id: req.params.id,
      p_status: text(body.status, 24),
      p_note: text(body.fulfillmentNote, 1000),
      p_actor: user.id,
    }));
  }));
  app.get(`${API}/admin/members`, route(async (req, res) => {
    await adminUser(req, res);
    const [members, settings] = await Promise.all([
      rpc<Array<{ userId: string; email: string; displayName: string | null; balance: number; createdAt: string }>>("bluearc_admin_members"),
      getAdminSettingsRaw(),
    ]);
    const discounts = getUserDiscounts(settings.media);
    res.json((members || []).map((m) => {
      const disc = discounts[m.userId];
      return {
        ...m,
        discountPercent: disc?.percent ?? 0,
        discountEnabled: disc ? disc.enabled : false,
        discountNote: disc?.note ?? "",
      };
    }));
  }));

  app.patch(`${API}/admin/members/:id`, route(async (req, res) => {
    requireCsrf(req);
    const actor = await adminUser(req, res);
    const targetId = req.params.id;
    if (!isUuid(targetId)) throw new BlueArcHttpError(400, "รหัสผู้ใช้ไม่ถูกต้อง");
    const body = bodyObject(req.body);

    const members = await rpc<Array<{ userId: string; email: string; displayName: string | null; balance: number; createdAt: string }>>("bluearc_admin_members");
    const target = (members || []).find((m) => m.userId === targetId);
    if (!target) throw new BlueArcHttpError(404, "ไม่พบข้อมูลผู้ใช้");

    const nextDisplayName = body.displayName !== undefined ? text(body.displayName, 80) : (target.displayName || "");
    const nextEmail = body.email !== undefined ? text(body.email, 254).toLowerCase() : target.email;
    const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";

    if (newPassword && newPassword.length < 6) {
      throw new BlueArcHttpError(400, "รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร");
    }
    if (nextEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
      throw new BlueArcHttpError(400, "รูปแบบอีเมลไม่ถูกต้อง");
    }

    const authAttrs: { email?: string; password?: string; user_metadata?: Record<string, unknown> } = {};
    if (nextEmail && nextEmail !== target.email) authAttrs.email = nextEmail;
    if (newPassword) authAttrs.password = newPassword;
    if (body.displayName !== undefined) authAttrs.user_metadata = { full_name: nextDisplayName, name: nextDisplayName };

    if (Object.keys(authAttrs).length > 0) {
      await adminUpdateSupabaseUser(targetId, authAttrs);
    }
    if (body.displayName !== undefined || (nextEmail && nextEmail !== target.email)) {
      await rpc("bluearc_user_bootstrap", {
        p_user_id: targetId,
        p_email: nextEmail || target.email,
        p_display_name: nextDisplayName || null,
      });
    }

    const balanceMode = text(body.balanceMode, 12);
    const balanceAmount = Number(body.balanceAmount ?? 0);
    const balanceNote = text(body.balanceNote, 120) || "ปรับยอดโดยผู้ดูแลร้าน";
    if (balanceMode && balanceMode !== "none" && Number.isFinite(balanceAmount) && balanceAmount >= 0) {
      const currentBal = Number(target.balance || 0);
      if (balanceMode === "add" && balanceAmount > 0) {
        await creditWalletSafe(targetId, balanceAmount, balanceNote, "admin_adjust", randomUUID());
      } else if (balanceMode === "deduct" && balanceAmount > 0) {
        await debitWalletSafe(targetId, balanceAmount, balanceNote, "admin_adjust", randomUUID());
      } else if (balanceMode === "set") {
        const diff = Math.round((balanceAmount - currentBal) * 100) / 100;
        if (diff > 0) {
          await creditWalletSafe(targetId, diff, balanceNote, "admin_adjust", randomUUID());
        } else if (diff < 0) {
          await debitWalletSafe(targetId, Math.abs(diff), balanceNote, "admin_adjust", randomUUID());
        }
      }
    }

    const settings = await getAdminSettingsRaw();
    let nextMedia = { ...settings.media };
    if (body.discountPercent !== undefined || body.discountEnabled !== undefined || body.discountNote !== undefined) {
      const discounts = getUserDiscounts(settings.media);
      const percent = Math.max(0, Math.min(90, Number(body.discountPercent ?? discounts[targetId]?.percent ?? 0) || 0));
      const enabled = body.discountEnabled !== undefined ? Boolean(body.discountEnabled) : percent > 0;
      const note = body.discountNote !== undefined ? text(body.discountNote, 120) : (discounts[targetId]?.note || "");
      const updated: Record<string, UserDiscountRecord> = {
        ...discounts,
        [targetId]: { percent, enabled: enabled && percent > 0, note, updatedAt: new Date().toISOString() },
      };
      nextMedia = { ...nextMedia, __userDiscounts: updated };
      await saveAdminSettingsRaw(settings.truewalletPhone, nextMedia, actor.id);
    }

    const refreshedMembers = await rpc<Array<{ userId: string; email: string; displayName: string | null; balance: number; createdAt: string }>>("bluearc_admin_members");
    const refreshedDiscounts = getUserDiscounts(nextMedia);
    res.json({
      members: (refreshedMembers || []).map((m) => {
        const disc = refreshedDiscounts[m.userId];
        return {
          ...m,
          discountPercent: disc?.percent ?? 0,
          discountEnabled: disc ? disc.enabled : false,
          discountNote: disc?.note ?? "",
        };
      }),
    });
  }));

  app.post(`${API}/admin/members/bulk-discount`, route(async (req, res) => {
    requireCsrf(req);
    const actor = await adminUser(req, res);
    const body = bodyObject(req.body);
    const userIds = Array.isArray(body.userIds) ? body.userIds.filter((id): id is string => isUuid(id)) : [];
    if (userIds.length === 0) throw new BlueArcHttpError(400, "กรุณาเลือกผู้ใช้อย่างน้อย 1 คน");
    const percent = Math.max(0, Math.min(90, Number(body.percent ?? 0) || 0));
    const enabled = body.enabled !== false && percent > 0;
    const note = text(body.note, 120);

    const settings = await getAdminSettingsRaw();
    const discounts = { ...getUserDiscounts(settings.media) };
    const now = new Date().toISOString();
    for (const uid of userIds) {
      discounts[uid] = { percent, enabled, note, updatedAt: now };
    }
    const nextMedia = { ...settings.media, __userDiscounts: discounts };
    await saveAdminSettingsRaw(settings.truewalletPhone, nextMedia, actor.id);

    const members = await rpc<Array<{ userId: string; email: string; displayName: string | null; balance: number; createdAt: string }>>("bluearc_admin_members");
    res.json({
      members: (members || []).map((m) => {
        const disc = discounts[m.userId];
        return {
          ...m,
          discountPercent: disc?.percent ?? 0,
          discountEnabled: disc ? disc.enabled : false,
          discountNote: disc?.note ?? "",
        };
      }),
    });
  }));
  app.get(`${API}/admin/topups`, route(async (req, res) => {
    await adminUser(req, res);
    res.json(await rpc("bluearc_admin_topups"));
  }));
  app.patch(`${API}/admin/topups/:id/reconcile`, route(async (req, res) => {
    requireCsrf(req);
    const user = await adminUser(req, res);
    if (!isUuid(req.params.id)) throw new BlueArcHttpError(400, "รหัสรายการเติมเงินไม่ถูกต้อง");
    const body = bodyObject(req.body);
    const resolution = text(body.resolution, 12);
    const amount = body.amount === null || body.amount === undefined || body.amount === "" ? null : Number(body.amount);
    if (resolution === "success" && (!Number.isFinite(amount) || Number(amount) <= 0 || Number(amount) > 1000000 || !hasAtMostTwoDecimalPlaces(Number(amount)))) {
      throw new BlueArcHttpError(400, "กรอกยอดที่ยืนยันจากประวัติผู้ให้บริการแล้วเท่านั้น");
    }
    if (resolution !== "success" && resolution !== "error") throw new BlueArcHttpError(400, "สถานะตรวจสอบไม่ถูกต้อง");
    const note = text(body.note, 500);
    const safeNote = note ? sanitizeProviderMessage(note, [process.env.TRUEMONEY_GIFT_API_KEY || ""]) : "";
    res.json(await rpc("bluearc_admin_reconcile_topup", {
      p_topup_id: req.params.id,
      p_resolution: resolution,
      p_amount: amount,
      p_note: safeNote,
      p_actor: user.id,
    }));
  }));
  app.get(`${API}/admin/audit`, route(async (req, res) => {
    await adminUser(req, res);
    res.json(await rpc("bluearc_admin_audit"));
  }));

  app.get(`${API}/minigames/status`, route(async (req, res) => {
    const user = await signedInBlueArcUser(req, res);
    res.setHeader("Cache-Control", "no-store");
    const settings = await getAdminSettingsRaw();
    const freeSpins = getFreeSpinsMap(settings.media)[user.id] ?? 0;
    res.json({ freeSpins });
  }));

  app.post(`${API}/minigames/play`, route(async (req, res) => {
    await rateLimit(req, "minigame", 30, 60000);
    requireCsrf(req);
    const user = await signedInBlueArcUser(req, res);
    const body = bodyObject(req.body);
    const gameId = text(body.gameId, 100);
    if (!gameId) throw new BlueArcHttpError(400, "ไม่พบข้อมูลมินิเกม");

    const settings = await getAdminSettingsRaw();
    const mgRaw = settings.media.__miniGames as { enabled?: boolean; games?: Array<{ id: string; title: string; price: number; enabled: boolean; prizes: Array<{ id: string; label: string; chance: number; rewardNote?: string; imageUrl?: string }> }> } | undefined;
    if (!mgRaw?.enabled) throw new BlueArcHttpError(409, "มินิเกมปิดให้บริการชั่วคราว");
    const game = (mgRaw.games || []).find((g) => g.id === gameId && g.enabled);
    if (!game) throw new BlueArcHttpError(404, "ไม่พบมินิเกมที่เลือก");
    if (!Array.isArray(game.prizes) || game.prizes.length === 0) throw new BlueArcHttpError(409, "เกมนี้ยังไม่มีรายการรางวัล");

    const playId = randomUUID();
    let usedFreeSpin = false;
    let remainingFreeSpins = 0;
    let newBalance: number | null = null;
    let workingMedia = { ...settings.media };

    try {
      const spinRes = await atomicConsumeFreeSpin(user.id);
      usedFreeSpin = Boolean(spinRes?.used);
      remainingFreeSpins = Number(spinRes?.remaining ?? 0);
    } catch (err) {
      if (err instanceof BlueArcHttpError && err.code === "SUPABASE_RPC_MISSING") {
        const freeSpinsMap = getFreeSpinsMap(workingMedia);
        const currentSpins = freeSpinsMap[user.id] ?? 0;
        if (currentSpins > 0) {
          usedFreeSpin = true;
          remainingFreeSpins = currentSpins - 1;
          if (remainingFreeSpins > 0) freeSpinsMap[user.id] = remainingFreeSpins;
          else delete freeSpinsMap[user.id];
          workingMedia = { ...workingMedia, __freeSpins: freeSpinsMap };
          await saveAdminSettingsRaw(settings.truewalletPhone, workingMedia, user.id);
        }
      } else {
        throw err;
      }
    }

    if (!usedFreeSpin && Number(game.price) > 0) {
      const debited = await debitWalletSafe(
        user.id,
        Number(game.price),
        `เล่นมินิเกม: ${game.title}`,
        "minigame",
        game.id,
        `minigame:debit:${playId}`,
      );
      newBalance = debited?.balance ?? null;
    }

    const validPrizes = game.prizes.filter((p) => Number(p.chance) > 0);
    const poolPrizes = validPrizes.length > 0 ? validPrizes : game.prizes;
    const totalWeight = poolPrizes.reduce((sum, p) => sum + Math.max(0, Number(p.chance) || 0), 0);
    let roll = secureRandomUnit() * (totalWeight > 0 ? totalWeight : poolPrizes.length);
    let won = poolPrizes[poolPrizes.length - 1];
    for (const p of poolPrizes) {
      roll -= totalWeight > 0 ? Math.max(0, Number(p.chance) || 0) : 1;
      if (roll <= 0) { won = p; break; }
    }

    const prizePoolKey = `prize:${won.id}`;
    let deliveredItem: string | null = null;
    try {
      const claimRes = await atomicClaimStockItems(prizePoolKey, 1);
      if (Array.isArray(claimRes?.claimed) && claimRes.claimed.length > 0) {
        deliveredItem = claimRes.claimed[0];
      }
    } catch (err) {
      if (err instanceof BlueArcHttpError && err.code === "SUPABASE_RPC_MISSING") {
        const pools = getStockPools(workingMedia);
        const prizePool = pools[prizePoolKey] || [];
        if (prizePool.length > 0) {
          deliveredItem = prizePool[0];
          workingMedia = {
            ...workingMedia,
            __stockPools: { ...pools, [prizePoolKey]: prizePool.slice(1) },
          };
          await saveAdminSettingsRaw(settings.truewalletPhone, workingMedia, user.id);
        }
      } else {
        console.error("[minigame] Atomic prize stock claim failed:", err instanceof Error ? err.message : err);
      }
    }

    await notifyEvent(settings.truewalletPhone, workingMedia, user.id, {
      category: "minigame",
      title: "ลูกค้าเล่นมินิเกม",
      detail: `${user.email} เล่น ${game.title} ได้รางวัล "${won.label}"${deliveredItem ? ` (ส่งมอบจากสต็อก: ${deliveredItem})` : ""}`,
      color: 0x8b5cf6,
    });

    res.json({
      prize: won,
      deliveredItem,
      usedFreeSpin,
      remainingFreeSpins,
      newBalance,
    });
  }));

  app.post(`${API}/codes/redeem`, route(async (req, res) => {
    await rateLimit(req, "redeem", 15, 60000);
    requireCsrf(req);
    const user = await signedInBlueArcUser(req, res);
    const body = bodyObject(req.body);
    const codeInput = text(body.code, 60).toUpperCase();
    if (!codeInput) throw new BlueArcHttpError(400, "กรุณากรอกโค้ดที่ต้องการใช้งาน");

    try {
      const atomicRes = await atomicRedeemPromoCode(user.id, user.email, codeInput);
      if (atomicRes.discountOnly) {
        return void res.json({
          type: atomicRes.type,
          value: atomicRes.value,
          code: atomicRes.code,
          message: atomicRes.type === "discount_percent"
            ? `โค้ดส่วนลด ${atomicRes.value}% พร้อมใช้งาน! นำไปกรอกตอนสั่งซื้อสินค้าได้เลย`
            : `โค้ดส่วนลด ${atomicRes.value} บาท พร้อมใช้งาน! นำไปกรอกตอนสั่งซื้อสินค้าได้เลย`,
        });
      }

      const settings = await getAdminSettingsRaw();
      await notifyEvent(settings.truewalletPhone, settings.media, user.id, {
        category: "code",
        title: "มีการแลกโค้ดสำเร็จ",
        detail: `${user.email} ใช้โค้ด ${atomicRes.code} (${atomicRes.type}: ${atomicRes.value})`,
        color: 0x06b6d4,
      });

      return void res.json({
        type: atomicRes.type,
        value: atomicRes.value,
        code: atomicRes.code,
        newBalance: atomicRes.newBalance,
        freeSpins: atomicRes.freeSpins,
        message: atomicRes.type === "wallet_credit"
          ? `แลกโค้ดสำเร็จ! ได้รับเงินเข้ากระเป๋า ฿${Number(atomicRes.value).toFixed(2)}`
          : `แลกโค้ดสำเร็จ! ได้รับสิทธิ์สุ่มมินิเกมฟรี ${Math.floor(Number(atomicRes.value))} ครั้ง`,
      });
    } catch (err) {
      if (err instanceof BlueArcHttpError && err.code !== "SUPABASE_RPC_MISSING") {
        const msg = err.message || "";
        if (msg.includes("CODE_NOT_FOUND")) throw new BlueArcHttpError(404, "ไม่พบโค้ดนี้หรือโค้ดถูกปิดใช้งานแล้ว");
        if (msg.includes("CODE_EXPIRED")) throw new BlueArcHttpError(400, "โค้ดนี้หมดอายุแล้ว");
        if (msg.includes("CODE_MAX_USES_REACHED")) throw new BlueArcHttpError(409, "โค้ดนี้มีผู้ใช้งานครบจำนวนสิทธิ์แล้ว");
        if (msg.includes("CODE_USER_LIMIT_REACHED")) throw new BlueArcHttpError(409, "บัญชีนี้ใช้โค้ดนี้ครบสิทธิ์แล้ว (จำกัด 1 โค้ดต่อบัญชี)");
        throw err;
      }
      if (!(err instanceof BlueArcHttpError)) throw err;
    }

    // Legacy fallback only when SUPABASE_RPC_MISSING
    const settings = await getAdminSettingsRaw();
    const codes = getCodes(settings.media);
    const redemptions = getCodeRedemptions(settings.media);
    const found = codes.find((c) => c.code.toUpperCase() === codeInput);
    if (!found || !found.enabled) throw new BlueArcHttpError(404, "ไม่พบโค้ดนี้หรือโค้ดถูกปิดใช้งานแล้ว");
    if (found.expiresAt && new Date(found.expiresAt).getTime() < Date.now()) {
      throw new BlueArcHttpError(400, "โค้ดนี้หมดอายุแล้ว");
    }
    if (found.maxUses > 0 && found.usedCount >= found.maxUses) {
      throw new BlueArcHttpError(409, "โค้ดนี้มีผู้ใช้งานครบจำนวนสิทธิ์แล้ว");
    }
    const userCount = redemptions.filter((r) => r.code.toUpperCase() === codeInput && r.userId === user.id).length;
    if (found.perUserLimit > 0 && userCount >= found.perUserLimit) {
      throw new BlueArcHttpError(409, "บัญชีนี้ใช้โค้ดนี้ครบสิทธิ์แล้ว (จำกัด 1 โค้ดต่อบัญชี)");
    }

    if (found.type === "discount_percent" || found.type === "discount_fixed") {
      return void res.json({
        type: found.type,
        value: found.value,
        code: found.code,
        message: found.type === "discount_percent"
          ? `โค้ดส่วนลด ${found.value}% พร้อมใช้งาน! นำไปกรอกตอนสั่งซื้อสินค้าได้เลย`
          : `โค้ดส่วนลด ${found.value} บาท พร้อมใช้งาน! นำไปกรอกตอนสั่งซื้อสินค้าได้เลย`,
      });
    }

    let workingMedia = { ...settings.media };
    let newBalance: number | null = null;
    let freeSpins: number | null = null;

    if (found.type === "free_spin") {
      const map = getFreeSpinsMap(workingMedia);
      const nextSpins = (map[user.id] ?? 0) + Math.max(1, Math.floor(found.value));
      map[user.id] = nextSpins;
      freeSpins = nextSpins;
      workingMedia = { ...workingMedia, __freeSpins: map };
    }

    const nextCodes = codes.map((c) => c.id === found.id ? { ...c, usedCount: c.usedCount + 1 } : c);
    const nextRedemptions = [
      { id: randomUUID(), code: found.code, userId: user.id, email: user.email, type: found.type, value: found.value, createdAt: new Date().toISOString() },
      ...redemptions,
    ].slice(0, 300);
    workingMedia = { ...workingMedia, __codes: nextCodes, __codeRedemptions: nextRedemptions };

    await saveAdminSettingsRaw(settings.truewalletPhone, workingMedia, user.id);
    if (found.type === "wallet_credit") {
      try {
        const credited = await creditWalletSafe(
          user.id,
          found.value,
          `แลกโค้ดรับเงิน ${found.code}`,
          "promo_code",
          found.code,
          `promo_code:${found.id}:${user.id}`,
        );
        newBalance = credited?.balance ?? null;
      } catch (error) {
        await saveAdminSettingsRaw(settings.truewalletPhone, settings.media, user.id).catch(() => undefined);
        throw error;
      }
    }

    await notifyEvent(settings.truewalletPhone, workingMedia, user.id, {
      category: "code",
      title: "มีการแลกโค้ดสำเร็จ",
      detail: `${user.email} ใช้โค้ด ${found.code} (${found.type}: ${found.value})`,
      color: 0x06b6d4,
    });

    res.json({
      type: found.type,
      value: found.value,
      code: found.code,
      newBalance,
      freeSpins,
      message: found.type === "wallet_credit"
        ? `แลกโค้ดสำเร็จ! ได้รับเงินเข้ากระเป๋า ฿${found.value.toFixed(2)}`
        : `แลกโค้ดสำเร็จ! ได้รับสิทธิ์สุ่มมินิเกมฟรี ${Math.floor(found.value)} ครั้ง`,
    });
  }));

  app.get(`${API}/admin/stock`, route(async (req, res) => {
    await adminUser(req, res);
    const settings = await getAdminSettingsRaw();
    res.json({ pools: getStockPools(settings.media) });
  }));

  app.put(`${API}/admin/stock`, route(async (req, res) => {
    requireCsrf(req);
    const user = await adminUser(req, res);
    const body = bodyObject(req.body);
    const targetKey = text(body.targetKey, 120);
    if (!targetKey) throw new BlueArcHttpError(400, "กรุณาเลือกสินค้าหรือรางวัลที่ต้องการจัดการสต็อก");
    const lines = Array.isArray(body.lines)
      ? body.lines.map((line) => (typeof line === "string" ? line.trim() : "")).filter(Boolean).slice(0, 5000)
      : [];
    const settings = await getAdminSettingsRaw();
    const pools = getStockPools(settings.media);
    const nextPools = { ...pools, [targetKey]: lines };
    if (lines.length === 0) delete nextPools[targetKey];
    const nextMedia = { ...settings.media, __stockPools: nextPools };
    await saveAdminSettingsRaw(settings.truewalletPhone, nextMedia, user.id);
    res.json({ pools: nextPools });
  }));

  app.get(`${API}/admin/codes`, route(async (req, res) => {
    await adminUser(req, res);
    const settings = await getAdminSettingsRaw();
    res.json({
      codes: getCodes(settings.media),
      redemptions: getCodeRedemptions(settings.media),
    });
  }));

  app.post(`${API}/admin/codes`, route(async (req, res) => {
    requireCsrf(req);
    const user = await adminUser(req, res);
    const body = bodyObject(req.body);
    const codeStr = text(body.code, 40).toUpperCase().replace(/[^A-Z0-9_-]/g, "");
    const type = text(body.type, 30) as PromoCodeType;
    const value = Number(body.value);
    const maxUses = Math.max(0, Math.floor(Number(body.maxUses) || 0));
    const perUserLimit = Math.max(0, Math.floor(Number(body.perUserLimit) ?? 1));
    const expiresAt = body.expiresAt ? text(body.expiresAt, 50) : null;
    const enabled = body.enabled !== false;
    const note = text(body.note, 160);

    if (!codeStr || codeStr.length < 3) throw new BlueArcHttpError(400, "กรุณากรอกรหัสโค้ดอย่างน้อย 3 ตัวอักษร (A-Z, 0-9)");
    if (!["wallet_credit", "discount_percent", "discount_fixed", "free_spin"].includes(type)) {
      throw new BlueArcHttpError(400, "ประเภทโค้ดไม่ถูกต้อง");
    }
    if (!Number.isFinite(value) || value <= 0) throw new BlueArcHttpError(400, "กรุณากรอกมูลค่าหรือจำนวนสิทธิ์มากกว่า 0");
    if (type === "discount_percent" && value > 100) throw new BlueArcHttpError(400, "ส่วนลดเปอร์เซ็นต์ต้องไม่เกิน 100%");

    const settings = await getAdminSettingsRaw();
    const codes = getCodes(settings.media);
    const existingId = text(body.id, 80);
    const duplicate = codes.find((c) => c.code.toUpperCase() === codeStr && c.id !== existingId);
    if (duplicate) throw new BlueArcHttpError(409, "มีโค้ดชื่อนี้อยู่ในระบบแล้ว");

    let nextCodes: PromoCodeRecord[];
    if (existingId && codes.some((c) => c.id === existingId)) {
      nextCodes = codes.map((c) => c.id === existingId ? { ...c, code: codeStr, type, value, maxUses, perUserLimit, expiresAt, enabled, note } : c);
    } else {
      const created: PromoCodeRecord = {
        id: randomUUID(),
        code: codeStr,
        type,
        value,
        maxUses,
        usedCount: 0,
        perUserLimit,
        expiresAt,
        enabled,
        note,
        createdAt: new Date().toISOString(),
      };
      nextCodes = [created, ...codes];
    }

    const nextMedia = { ...settings.media, __codes: nextCodes };
    await saveAdminSettingsRaw(settings.truewalletPhone, nextMedia, user.id);
    res.status(201).json({ codes: nextCodes });
  }));

  app.delete(`${API}/admin/codes/:id`, route(async (req, res) => {
    requireCsrf(req);
    const user = await adminUser(req, res);
    const id = text(req.params.id, 80);
    const settings = await getAdminSettingsRaw();
    const nextCodes = getCodes(settings.media).filter((c) => c.id !== id);
    await saveAdminSettingsRaw(settings.truewalletPhone, { ...settings.media, __codes: nextCodes }, user.id);
    res.json({ codes: nextCodes });
  }));

  app.get(`${API}/admin/notifications`, route(async (req, res) => {
    await adminUser(req, res);
    const settings = await getAdminSettingsRaw();
    res.json({
      config: getNotificationConfig(settings.media),
      notifications: getNotifications(settings.media),
    });
  }));

  app.put(`${API}/admin/notifications`, route(async (req, res) => {
    requireCsrf(req);
    const user = await adminUser(req, res);
    const body = bodyObject(req.body);
    const config = {
      discordWebhookUrl: text(body.discordWebhookUrl, 400),
      notifyOrder: body.notifyOrder !== false,
      notifyTopup: body.notifyTopup !== false,
      notifyCode: body.notifyCode !== false,
      notifyMiniGame: body.notifyMiniGame !== false,
      notifyLowStock: body.notifyLowStock !== false,
    };
    const settings = await getAdminSettingsRaw();
    await saveAdminSettingsRaw(settings.truewalletPhone, { ...settings.media, __notificationConfig: config }, user.id);
    res.json({ config });
  }));

  app.post(`${API}/admin/notifications/test`, route(async (req, res) => {
    requireCsrf(req);
    await adminUser(req, res);
    const body = bodyObject(req.body);
    const settings = await getAdminSettingsRaw();
    const url = text(body.discordWebhookUrl, 400) || getNotificationConfig(settings.media).discordWebhookUrl;
    if (!url) throw new BlueArcHttpError(400, "กรุณากรอกลิงก์ Discord Webhook ก่อนทดสอบ");
    const ok = await sendDiscordWebhook(url, "ทดสอบการแจ้งเตือน BlueArc", "เชื่อมต่อ Discord Webhook สำเร็จ พร้อมรับแจ้งเตือนออเดอร์และเติมเงินแล้ว", 0x16a34a);
    if (!ok) throw new BlueArcHttpError(400, "ส่งข้อความไปยัง Discord Webhook ไม่สำเร็จ กรุณาตรวจสอบลิงก์");
    res.json({ ok: true });
  }));

  app.post(`${API}/admin/notifications/read`, route(async (req, res) => {
    requireCsrf(req);
    const user = await adminUser(req, res);
    const body = bodyObject(req.body);
    const settings = await getAdminSettingsRaw();
    const nextList = body.clear === true
      ? []
      : getNotifications(settings.media).map((n) => ({ ...n, read: true }));
    await saveAdminSettingsRaw(settings.truewalletPhone, { ...settings.media, __notifications: nextList }, user.id);
    res.json({ notifications: nextList });
  }));


  app.post(`${API}/auth/email-otp/send`, route(async (req, res) => {
    requireCsrf(req);
    const user = await signedInBlueArcUser(req, res);
    await rateLimit(req, "otp_send", 3, 15 * 60 * 1000, user.id);

    const settings = await getAdminSettingsRaw();
    const verifiedMap = getVerifiedEmails(settings.media);
    if (verifiedMap[user.id]?.email?.toLowerCase() === user.email.toLowerCase()) {
      throw new BlueArcHttpError(400, "อีเมลนี้ได้รับการยืนยันแล้ว");
    }

    const otp = String(randomInt(100000, 1000000));
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    const themeObj = settings.media.__theme && typeof settings.media.__theme === "object" ? settings.media.__theme as Record<string, unknown> : {};
    const brandName = typeof themeObj.brandName === "string" && themeObj.brandName.trim() ? themeObj.brandName.trim() : "BlueArc";
    const perk = getEmailVerifyPerk(settings.media);
    const perkSummary = formatEmailVerifyPerkSummary(perk);
    const mailRes = await sendOtpEmailIfConfigured({ to: user.email, brandName, otp, perkSummary });

    if (!mailRes.sent) {
      throw new BlueArcHttpError(
        503,
        "ระบบส่งอีเมลยังไม่ได้ตั้งค่า (RESEND_API_KEY) กรุณาติดต่อผู้ดูแลระบบ",
        "EMAIL_PROVIDER_UNCONFIGURED",
      );
    }

    // Store only HMAC-SHA256 hash + attempt counter (never plaintext OTP, never leak OTP in response)
    const otps = getEmailOtps(settings.media);
    otps[user.id] = {
      otpHash: hashEmailOtp(user.id, user.email, otp),
      email: user.email,
      attempts: 0,
      expiresAt,
    };
    await saveAdminSettingsRaw(settings.truewalletPhone, { ...settings.media, __emailOtps: otps }, user.id);

    res.json({
      sent: true,
      provider: mailRes.provider,
      expiresAt,
      message: `ส่งรหัส OTP 6 หลักไปยัง ${user.email} แล้ว กรุณาเช็กกล่องจดหมายของคุณ`,
    });
  }));

  app.post(`${API}/auth/email-otp/verify`, route(async (req, res) => {
    requireCsrf(req);
    const user = await signedInBlueArcUser(req, res);
    await rateLimit(req, "otp_verify", 10, 15 * 60 * 1000, user.id);

    const body = bodyObject(req.body);
    const code = text(body.otp, 12).replace(/\s+/g, "");
    if (!/^\d{6}$/.test(code)) {
      throw new BlueArcHttpError(400, "กรุณากรอกรหัส OTP 6 หลักให้ครบถ้วน");
    }
    const settings = await getAdminSettingsRaw();
    const verifiedMap = getVerifiedEmails(settings.media);
    if (verifiedMap[user.id]?.email?.toLowerCase() === user.email.toLowerCase()) {
      return void res.json({ verified: true, grantedSummary: "", emailVerified: true });
    }
    const otps = getEmailOtps(settings.media);
    const record = otps[user.id];
    if (!record || record.email.toLowerCase() !== user.email.toLowerCase()) {
      throw new BlueArcHttpError(400, "ยังไม่ได้ขอรหัส OTP กรุณากดส่งรหัสก่อน");
    }
    if (new Date(record.expiresAt).getTime() < Date.now()) {
      delete otps[user.id];
      await saveAdminSettingsRaw(settings.truewalletPhone, { ...settings.media, __emailOtps: otps }, user.id);
      throw new BlueArcHttpError(400, "รหัส OTP หมดอายุแล้ว กรุณากดส่งรหัสใหม่อีกครั้ง");
    }

    const attempts = Number(record.attempts ?? 0);
    if (attempts >= 5) {
      delete otps[user.id];
      await saveAdminSettingsRaw(settings.truewalletPhone, { ...settings.media, __emailOtps: otps }, user.id);
      throw new BlueArcHttpError(429, "กรอกรหัส OTP ผิดเกิน 5 ครั้ง กรุณาขอรหัสใหม่", "OTP_MAX_ATTEMPTS");
    }

    const isValid = record.otpHash
      ? verifyEmailOtpHash(user.id, user.email, code, record.otpHash)
      : record.code === code;

    if (!isValid) {
      otps[user.id] = { ...record, attempts: attempts + 1 };
      await saveAdminSettingsRaw(settings.truewalletPhone, { ...settings.media, __emailOtps: otps }, user.id);
      throw new BlueArcHttpError(400, `รหัส OTP ไม่ถูกต้อง (เหลือสิทธิ์ลองอีก ${Math.max(0, 4 - attempts)} ครั้ง)`);
    }

    delete otps[user.id];
    verifiedMap[user.id] = { email: user.email, verifiedAt: new Date().toISOString() };
    let nextMedia: Record<string, unknown> = {
      ...settings.media,
      __emailOtps: otps,
      __verifiedEmails: verifiedMap,
    };

    const perk = getEmailVerifyPerk(settings.media);
    let grantedSummary = "";
    if (perk.enabled && perk.value > 0) {
      if (perk.rewardType === "wallet_credit") {
        await creditWalletSafe(
          user.id,
          perk.value,
          "โบนัสยืนยันอีเมล",
          "email_verify",
          user.id,
          `email_verify:${user.id}`,
        );
        grantedSummary = `รับเครดิตเข้ากระเป๋า ${perk.value} บาทเรียบร้อย`;
      } else if (perk.rewardType === "free_spin") {
        const spins = getFreeSpinsMap(nextMedia);
        const addCount = Math.max(1, Math.floor(perk.value));
        spins[user.id] = (spins[user.id] || 0) + addCount;
        nextMedia = { ...nextMedia, __freeSpins: spins };
        grantedSummary = `รับสิทธิ์สุ่มมินิเกมฟรี ${addCount} ครั้งเรียบร้อย`;
      } else if (perk.rewardType === "discount_percent") {
        const discounts = getUserDiscounts(nextMedia);
        const existing = discounts[user.id];
        const nextPercent = Math.min(90, Math.max(existing?.percent ?? 0, perk.value));
        discounts[user.id] = {
          percent: nextPercent,
          enabled: true,
          note: perk.note || "สิทธิ์ส่วนลดจากยืนยันอีเมล",
          updatedAt: new Date().toISOString(),
        };
        nextMedia = { ...nextMedia, __userDiscounts: discounts };
        grantedSummary = `ปลดล็อกส่วนลดทั้งร้าน ${nextPercent}% เรียบร้อย`;
      }
    }

    await saveAdminSettingsRaw(settings.truewalletPhone, nextMedia, user.id);
    res.json({ verified: true, grantedSummary, emailVerified: true });
  }));

  app.get(`${API}/admin/email-verify-perk`, route(async (req, res) => {
    await adminUser(req, res);
    const settings = await getAdminSettingsRaw();
    res.json({ perk: getEmailVerifyPerk(settings.media) });
  }));

  app.put(`${API}/admin/email-verify-perk`, route(async (req, res) => {
    requireCsrf(req);
    const user = await adminUser(req, res);
    const body = bodyObject(req.body);
    const rewardType = body.rewardType === "free_spin" || body.rewardType === "discount_percent" ? body.rewardType : "wallet_credit";
    const value = Number(body.value);
    if (!Number.isFinite(value) || value <= 0) {
      throw new BlueArcHttpError(400, "กรุณากรอกมูลค่าหรือจำนวนสิทธิ์มากกว่า 0");
    }
    if (rewardType === "discount_percent" && value > 90) {
      throw new BlueArcHttpError(400, "ส่วนลดต้องไม่เกิน 90%");
    }
    const perk = {
      enabled: body.enabled === true,
      rewardType,
      value: Math.round(value * 100) / 100,
      note: text(body.note, 200),
    };
    const settings = await getAdminSettingsRaw();
    await saveAdminSettingsRaw(settings.truewalletPhone, { ...settings.media, __emailVerifyPerk: perk }, user.id);
    res.json({ perk });
  }));

  app.get(`${API}/store-pulse`, route(async (_req, res) => {
    res.setHeader("Cache-Control", "public, max-age=15, s-maxage=30, stale-while-revalidate=60");
    const [members, orders] = await Promise.all([
      rpc<Array<{ userId: string }>>("bluearc_admin_members").catch(() => []),
      rpc<Array<{ id: string; status: string; createdAt: string; email?: string; items?: Array<{ title?: string; quantity?: number }> }>>("bluearc_admin_orders").catch(() => []),
    ]);
    const validOrders = (Array.isArray(orders) ? orders : []).filter((o) => !["cancelled", "failed", "refunded"].includes(String(o.status || "")));
    const soldCount = validOrders.reduce((sum, o) => {
      const q = Array.isArray(o.items) ? o.items.reduce((s, it) => s + Math.max(1, Number(it.quantity || 1)), 0) : 1;
      return sum + q;
    }, 0);
    const recentPurchases = validOrders.slice(0, 6).map((o) => {
      const rawName = String(o.email || "user").split("@")[0] || "user";
      const maskedBuyer = rawName.length <= 3 ? `${rawName[0] || "u"}***` : `${rawName.slice(0, 3)}***`;
      const firstItem = Array.isArray(o.items) && o.items[0] ? o.items[0] : null;
      return {
        id: o.id,
        buyer: maskedBuyer,
        title: firstItem?.title || "สินค้าดิจิทัล",
        quantity: Math.max(1, Number(firstItem?.quantity || 1)),
        createdAt: o.createdAt,
      };
    });
    res.json({
      memberCount: Array.isArray(members) ? members.length : 0,
      soldCount,
      recentPurchases,
    });
  }));

  app.get(`${API}/admin/ai/state`, route(async (req, res) => {
    await adminUser(req, res);
    const settings = await getAdminSettingsRaw();
    const cfg = getAiConfig(settings.media);
    const snapshots = getAiSnapshots(settings.media).map((s) => ({
      id: s.id,
      createdAt: s.createdAt,
      summary: s.summary,
      productCount: s.products.length,
      categoryCount: s.categories.length,
    }));
    res.json({
      config: {
        model: cfg.model,
        baseUrl: cfg.baseUrl,
        hasCustomKey: Boolean(cfg.apiKey),
      },
      snapshots,
    });
  }));

  app.put(`${API}/admin/ai/config`, route(async (req, res) => {
    requireCsrf(req);
    const user = await adminUser(req, res);
    const body = bodyObject(req.body);
    const settings = await getAdminSettingsRaw();
    const prev = getAiConfig(settings.media);
    const nextCfg = {
      model: text(body.model, 120) || prev.model,
      baseUrl: text(body.baseUrl, 400) || prev.baseUrl,
      apiKey: typeof body.apiKey === "string" && body.apiKey.trim() ? body.apiKey.trim() : prev.apiKey,
    };
    await saveAdminSettingsRaw(settings.truewalletPhone, { ...settings.media, __aiConfig: nextCfg }, user.id);
    res.json({
      config: {
        model: nextCfg.model,
        baseUrl: nextCfg.baseUrl,
        hasCustomKey: Boolean(nextCfg.apiKey),
      },
    });
  }));

  app.post(`${API}/admin/ai/chat`, route(async (req, res) => {
    requireCsrf(req);
    const user = await adminUser(req, res);
    const body = bodyObject(req.body);
    const rawMessages = Array.isArray(body.messages) ? body.messages : [];
    const messages = rawMessages
      .filter((m): m is { role: "user" | "assistant"; content: string } =>
        Boolean(m && typeof m === "object" && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
      )
      .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));
    if (messages.length === 0) {
      throw new BlueArcHttpError(400, "กรุณาพิมพ์คำสั่งให้ผู้ช่วย AI");
    }
    const result = await runAiAssistantChat(messages, user.id);
    res.json(result);
  }));

  app.post(`${API}/admin/ai/confirm`, route(async (req, res) => {
    requireCsrf(req);
    const user = await adminUser(req, res);
    const body = bodyObject(req.body);
    const tool = text(body.tool, 80);
    const args = bodyObject(body.args);
    if (!tool) throw new BlueArcHttpError(400, "ไม่พบคำสั่งที่ต้องการยืนยัน");
    const result = await executeConfirmedAiAction(tool, args, user.id);
    res.json(result);
  }));

  app.post(`${API}/admin/ai/snapshot`, route(async (req, res) => {
    requireCsrf(req);
    const user = await adminUser(req, res);
    const body = bodyObject(req.body);
    const snap = await createStoreSnapshot(text(body.summary, 160) || "บันทึกจุดย้อนเวลาด้วยตนเอง", user.id);
    res.json({
      snapshot: {
        id: snap.id,
        createdAt: snap.createdAt,
        summary: snap.summary,
        productCount: snap.products.length,
        categoryCount: snap.categories.length,
      },
    });
  }));

  app.post(`${API}/admin/ai/rollback/:id`, route(async (req, res) => {
    requireCsrf(req);
    const user = await adminUser(req, res);
    const id = text(req.params.id, 80);
    if (!id) throw new BlueArcHttpError(400, "ไม่พบรหัสจุดย้อนเวลา");
    const result = await rollbackToSnapshot(id, user.id);
    res.json({
      ok: true,
      restoredSummary: result.restoredSummary,
      snapshots: result.snapshots.map((s) => ({
        id: s.id,
        createdAt: s.createdAt,
        summary: s.summary,
        productCount: s.products.length,
        categoryCount: s.categories.length,
      })),
    });
  }));

  app.get(`${API}/referral/me`, route(async (req, res) => {
    const user = await signedInBlueArcUser(req, res);
    const settings = await getAdminSettingsRaw();
    const refCfg = getReferralConfig(settings.media);
    const refStore = getReferralsStore(settings.media);
    let myCode = refStore.codes[user.id];
    if (!myCode) {
      myCode = `BA${user.id.replace(/-/g, "").slice(0, 6).toUpperCase()}`;
      refStore.codes[user.id] = myCode;
      await saveAdminSettingsRaw(settings.truewalletPhone, { ...settings.media, __referrals: refStore }, user.id).catch(() => undefined);
    }
    const myStats = refStore.stats[user.id] || { count: 0, totalEarned: 0 };
    res.json({
      config: refCfg,
      myCode,
      referredBy: Boolean(refStore.referredBy[user.id]),
      invitedCount: myStats.count,
      totalEarned: myStats.totalEarned,
    });
  }));

  app.post(`${API}/referral/apply`, route(async (req, res) => {
    requireCsrf(req);
    const user = await signedInBlueArcUser(req, res);
    const body = bodyObject(req.body);
    const code = text(body.code, 40).toUpperCase();
    if (!code) throw new BlueArcHttpError(400, "กรุณากรอกโค้ดแนะนำเพื่อน");
    const settings = await getAdminSettingsRaw();
    const refCfg = getReferralConfig(settings.media);
    if (!refCfg.enabled) throw new BlueArcHttpError(400, "ระบบแนะนำเพื่อนยังไม่เปิดใช้งาน");
    const refStore = getReferralsStore(settings.media);
    if (refStore.referredBy[user.id]) throw new BlueArcHttpError(400, "บัญชีนี้เคยใช้โค้ดแนะนำเพื่อนไปแล้ว");
    const ownerEntry = Object.entries(refStore.codes).find(([, c]) => c.toUpperCase() === code);
    if (!ownerEntry) throw new BlueArcHttpError(404, "ไม่พบโค้ดแนะนำเพื่อนนี้");
    const [referrerId] = ownerEntry;
    if (referrerId === user.id) throw new BlueArcHttpError(400, "ไม่สามารถใช้โค้ดของตัวเองได้");

    refStore.referredBy[user.id] = referrerId;
    const prev = refStore.stats[referrerId] || { count: 0, totalEarned: 0 };
    refStore.stats[referrerId] = { count: prev.count + 1, totalEarned: prev.totalEarned };
    await saveAdminSettingsRaw(settings.truewalletPhone, { ...settings.media, __referrals: refStore }, user.id);

    if (refCfg.welcomeBonus > 0) {
      await creditWalletSafe(user.id, refCfg.welcomeBonus, `โบนัสต้อนรับจากโค้ดแนะนำเพื่อน ${code}`, "referral_welcome", user.id).catch(() => undefined);
    }
    res.json({ ok: true, welcomeBonus: refCfg.welcomeBonus });
  }));

  app.get(`${API}/tickets`, route(async (req, res) => {
    const user = await signedInBlueArcUser(req, res);
    const settings = await getAdminSettingsRaw();
    const all = getTickets(settings.media);
    res.json({ tickets: all.filter((t) => t.userId === user.id) });
  }));

  app.post(`${API}/tickets`, route(async (req, res) => {
    requireCsrf(req);
    const user = await signedInBlueArcUser(req, res);
    const body = bodyObject(req.body);
    const orderId = text(body.orderId, 80);
    const orderNumber = text(body.orderNumber, 80);
    const subject = text(body.subject, 120) || "แจ้งปัญหาออเดอร์";
    const message = text(body.message, 1000);
    if (!orderId || !message) throw new BlueArcHttpError(400, "กรุณาระบุรายละเอียดปัญหาที่พบ");
    const settings = await getAdminSettingsRaw();
    const tickets = getTickets(settings.media);
    const now = new Date().toISOString();
    const created: SupportTicketRecord = {
      id: randomUUID(),
      orderId,
      orderNumber: orderNumber || orderId.slice(0, 8),
      userId: user.id,
      email: user.email,
      subject,
      message,
      status: "open",
      adminReply: "",
      replacementCode: "",
      createdAt: now,
      updatedAt: now,
    };
    const nextTickets = [created, ...tickets].slice(0, 200);
    await notifyEvent(settings.truewalletPhone, { ...settings.media, __tickets: nextTickets }, user.id, {
      category: "order",
      title: `แจ้งเคลม/ปัญหาออเดอร์ #${created.orderNumber}`,
      detail: `จาก ${user.email}: ${subject} — ${message.slice(0, 120)}`,
      color: 0xf59e0b,
    });
    res.status(201).json({ ticket: created });
  }));

  app.post(`${API}/reviews`, route(async (req, res) => {
    requireCsrf(req);
    const user = await signedInBlueArcUser(req, res);
    const body = bodyObject(req.body);
    const productId = text(body.productId, 80);
    const rating = Math.max(1, Math.min(5, Math.round(Number(body.rating ?? 5))));
    const comment = text(body.comment, 400);
    if (!productId || !comment) throw new BlueArcHttpError(400, "กรุณาเลือกคะแนนและเขียนรีวิว");
    const settings = await getAdminSettingsRaw();
    const reviews = getReviews(settings.media);
    const rawName = (user.user_metadata?.full_name as string) || user.email.split("@")[0] || "ลูกค้า";
    const masked = rawName.length <= 3 ? `${rawName[0] || "u"}***` : `${rawName.slice(0, 3)}***`;
    const created: ReviewRecord = {
      id: randomUUID(),
      productId,
      userId: user.id,
      buyerName: masked,
      rating,
      comment,
      createdAt: new Date().toISOString(),
    };
    const nextReviews = [created, ...reviews].slice(0, 300);
    await saveAdminSettingsRaw(settings.truewalletPhone, { ...settings.media, __reviews: nextReviews }, user.id);
    res.status(201).json({ review: created });
  }));

  app.get(`${API}/admin/growth`, route(async (req, res) => {
    await adminUser(req, res);
    const settings = await getAdminSettingsRaw();
    res.json({
      vipTiers: getVipTiersConfig(settings.media),
      flashSale: getFlashSaleConfig(settings.media),
      referral: getReferralConfig(settings.media),
      referralStats: getReferralsStore(settings.media).stats,
      tickets: getTickets(settings.media),
      reviews: getReviews(settings.media),
    });
  }));

  app.put(`${API}/admin/vip-tiers`, route(async (req, res) => {
    requireCsrf(req);
    const user = await adminUser(req, res);
    const body = bodyObject(req.body);
    const settings = await getAdminSettingsRaw();
    await saveAdminSettingsRaw(settings.truewalletPhone, { ...settings.media, __vipTiersConfig: body }, user.id);
    res.json({ vipTiers: getVipTiersConfig({ __vipTiersConfig: body }) });
  }));

  app.put(`${API}/admin/flash-sale`, route(async (req, res) => {
    requireCsrf(req);
    const user = await adminUser(req, res);
    const body = bodyObject(req.body);
    const settings = await getAdminSettingsRaw();
    await saveAdminSettingsRaw(settings.truewalletPhone, { ...settings.media, __flashSale: body }, user.id);
    res.json({ flashSale: getFlashSaleConfig({ __flashSale: body }) });
  }));

  app.put(`${API}/admin/referral`, route(async (req, res) => {
    requireCsrf(req);
    const user = await adminUser(req, res);
    const body = bodyObject(req.body);
    const settings = await getAdminSettingsRaw();
    await saveAdminSettingsRaw(settings.truewalletPhone, { ...settings.media, __referralConfig: body }, user.id);
    res.json({ referral: getReferralConfig({ __referralConfig: body }) });
  }));

  app.patch(`${API}/admin/tickets/:id`, route(async (req, res) => {
    requireCsrf(req);
    const user = await adminUser(req, res);
    const id = text(req.params.id, 80);
    const body = bodyObject(req.body);
    const settings = await getAdminSettingsRaw();
    const tickets = getTickets(settings.media);
    const status = (["open", "investigating", "resolved", "rejected"].includes(String(body.status)) ? String(body.status) : "resolved") as SupportTicketRecord["status"];
    const nextTickets = tickets.map((t) =>
      t.id === id
        ? {
            ...t,
            status,
            adminReply: body.adminReply !== undefined ? text(body.adminReply, 1000) : t.adminReply,
            replacementCode: body.replacementCode !== undefined ? text(body.replacementCode, 1000) : t.replacementCode,
            updatedAt: new Date().toISOString(),
          }
        : t
    );
    await saveAdminSettingsRaw(settings.truewalletPhone, { ...settings.media, __tickets: nextTickets }, user.id);
    res.json({ tickets: nextTickets });
  }));

  app.delete(`${API}/admin/reviews/:id`, route(async (req, res) => {
    requireCsrf(req);
    const user = await adminUser(req, res);
    const id = text(req.params.id, 80);
    const settings = await getAdminSettingsRaw();
    const nextReviews = getReviews(settings.media).filter((r) => r.id !== id);
    await saveAdminSettingsRaw(settings.truewalletPhone, { ...settings.media, __reviews: nextReviews }, user.id);
    res.json({ reviews: nextReviews });
  }));
}
