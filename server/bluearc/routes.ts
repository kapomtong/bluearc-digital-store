import { createHash, randomUUID } from "node:crypto";
import type { Express, Request, Response } from "express";
import {
  assertCsrf,
  BlueArcHttpError,
  bootstrapUser,
  clearAuthSession,
  currentSupabaseUser,
  envDiagnostics,
  extractAccessToken,
  getSupabaseUrl,
  supabaseAuthHeaders,
  issueCsrfToken,
  requireAdmin,
  requireUser,
  rpc,
  setAuthSession,
  signIn,
  signOut,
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
    res.json({ user: userView(session.user), isAdmin: Boolean(process.env.BLUEARC_ADMIN_EMAIL && session.user.email.toLowerCase() === process.env.BLUEARC_ADMIN_EMAIL.trim().toLowerCase()) });
  }));

  app.get(`${API}/auth/me`, route(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const user = await currentUser(req, res);
    if (!user) return void res.json({ user: null, isAdmin: false });
    await bootstrapUser(user);
    res.json({ user: userView(user), isAdmin: Boolean(process.env.BLUEARC_ADMIN_EMAIL && user.email.toLowerCase() === process.env.BLUEARC_ADMIN_EMAIL.trim().toLowerCase()) });
  }));

  app.post(`${API}/auth/logout`, route(async (req, res) => {
    requireCsrf(req);
    await signOut(extractAccessToken(req));
    clearAuthSession(req, res);
    res.json({ ok: true });
  }));

  app.get(`${API}/catalog`, route(async (_req, res) => {
    res.setHeader("Cache-Control", "public, max-age=30, stale-while-revalidate=60");
    res.json(await rpc("bluearc_public_catalog"));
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
    requireCsrf(req);
    const user = await signedInBlueArcUser(req, res);
    const body = bodyObject(req.body);
    const productId = body.productId;
    const requestKey = body.requestKey;
    const quantity = Number(body.quantity);
    if (!isUuid(productId) || !isUuid(requestKey) || !Number.isInteger(quantity)) throw new BlueArcHttpError(400, "ข้อมูลคำสั่งซื้อไม่ถูกต้อง");
    const metadata = {
      targetAccount: text(body.targetAccount, 100),
      targetServer: text(body.targetServer, 100),
    };
    const order = await rpc("bluearc_checkout", {
      p_user_id: user.id,
      p_product_id: productId,
      p_quantity: quantity,
      p_request_key: requestKey,
      p_item_metadata: metadata,
    });
    res.status(201).json({ order });
  }));

  app.post(`${API}/wallet/truewallet`, route(async (req, res) => {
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
    const media = body.media && typeof body.media === "object" && !Array.isArray(body.media) ? body.media : {};
    res.json(await rpc("bluearc_admin_save_settings", { p_phone: text(body.truewalletPhone, 24), p_media: media, p_actor: user.id }));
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
    res.json(await rpc("bluearc_admin_members"));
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
}
