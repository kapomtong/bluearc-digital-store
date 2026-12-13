import { randomBytes, timingSafeEqual } from "node:crypto";
import type { Request, Response as ExpressResponse } from "express";
import { parse } from "cookie";

const SUPABASE_HOST = "uoqlgwdkuqfkkgaqfqqy.supabase.co";
const ACCESS_COOKIE = "bluearc_access";
const REFRESH_COOKIE = "bluearc_refresh";
const CSRF_COOKIE = "bluearc_csrf";

export class BlueArcHttpError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
    this.name = "BlueArcHttpError";
  }
}

export interface SupabaseUser {
  id: string;
  email: string;
  email_confirmed_at?: string | null;
  confirmed_at?: string | null;
  user_metadata?: { full_name?: string; name?: string; [key: string]: unknown };
}

type AuthSession = {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  user?: SupabaseUser;
};

function readEnv(...names: string[]) {
  for (const name of names) {
    const value = process.env[name]?.trim();
    if (value) return value;
  }
  return "";
}

function isJwtToken(key: string) {
  return key.split(".").length === 3;
}

export function supabaseAuthHeaders(key: string): Record<string, string> {
  return isJwtToken(key)
    ? { apikey: key, Authorization: `Bearer ${key}` }
    : { apikey: key };
}

export function envDiagnostics() {
  return {
    supabaseUrl: Boolean(readEnv("SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL")),
    publishableKey: Boolean(readEnv("SUPABASE_PUBLISHABLE_KEY", "SUPABASE_ANON_KEY", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "NEXT_PUBLIC_SUPABASE_ANON_KEY")),
    secretKey: Boolean(readEnv("SUPABASE_SECRET_KEY", "SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SERVICE_KEY")),
    adminEmail: Boolean(readEnv("BLUEARC_ADMIN_EMAIL")),
  };
}

function publishableKey() {
  const key = readEnv("SUPABASE_PUBLISHABLE_KEY", "SUPABASE_ANON_KEY", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "NEXT_PUBLIC_SUPABASE_ANON_KEY");
  if (!key) throw new BlueArcHttpError(503, "ระบบยืนยันตัวตนยังตั้งค่าไม่ครบ");
  return key;
}

function serviceKey() {
  const key = readEnv("SUPABASE_SECRET_KEY", "SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SERVICE_KEY");
  if (!key) throw new BlueArcHttpError(503, "ระบบฐานข้อมูลยังตั้งค่าไม่ครบ");
  return key;
}

export function getSupabaseUrl() {
  const configured = readEnv("SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL") || `https://${SUPABASE_HOST}`;
  let parsed: URL;
  try { parsed = new URL(configured); } catch {
    throw new BlueArcHttpError(503, "Supabase URL ฝั่งเซิร์ฟเวอร์ไม่ถูกต้อง");
  }
  if (parsed.protocol !== "https:" || parsed.hostname.toLowerCase() !== SUPABASE_HOST || parsed.pathname !== "/" || parsed.search || parsed.hash) {
    throw new BlueArcHttpError(503, "Supabase URL ไม่ตรงกับโปรเจกต์ BlueArc ที่กำหนด");
  }
  return parsed.origin;
}

function forwardedHttps(req: Request) {
  const forwarded = req.header("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  return forwarded === "https" || req.header("origin")?.startsWith("https://") === true;
}

function appendCookie(res: ExpressResponse, name: string, value: string, req: Request, options: { httpOnly: boolean; maxAge?: number }) {
  const secure = forwardedHttps(req);
  const attributes = ["Path=/api", `SameSite=${secure ? "None" : "Lax"}`];
  if (options.httpOnly) attributes.push("HttpOnly");
  if (secure) attributes.push("Secure");
  if (options.maxAge !== undefined) attributes.push(`Max-Age=${options.maxAge}`);
  res.append("Set-Cookie", `${name}=${encodeURIComponent(value)}; ${attributes.join("; ")}`);
}

export function setAuthSession(req: Request, res: ExpressResponse, session: AuthSession) {
  if (!session.access_token || !session.refresh_token) return;
  const maxAge = Math.max(60, Math.min(Number(session.expires_in) || 3600, 60 * 60 * 24 * 7));
  appendCookie(res, ACCESS_COOKIE, session.access_token, req, { httpOnly: true, maxAge });
  appendCookie(res, REFRESH_COOKIE, session.refresh_token, req, { httpOnly: true, maxAge: 60 * 60 * 24 * 30 });
}

export function clearAuthSession(req: Request, res: ExpressResponse) {
  appendCookie(res, ACCESS_COOKIE, "", req, { httpOnly: true, maxAge: 0 });
  appendCookie(res, REFRESH_COOKIE, "", req, { httpOnly: true, maxAge: 0 });
}

function getCookies(req: Request) {
  return parse(req.headers.cookie || "");
}

function accessToken(req: Request) {
  const authorization = req.header("authorization");
  const bearer = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  return bearer || getCookies(req)[ACCESS_COOKIE] || "";
}

export function issueCsrfToken(req: Request, res: ExpressResponse) {
  const existing = getCookies(req)[CSRF_COOKIE];
  const token = existing && /^[a-f0-9]{48,96}$/i.test(existing) ? existing : randomBytes(32).toString("hex");
  appendCookie(res, CSRF_COOKIE, token, req, { httpOnly: false, maxAge: 60 * 60 * 24 * 30 });
  return token;
}

export function assertCsrf(req: Request) {
  const cookieValue = getCookies(req)[CSRF_COOKIE] || "";
  const headerValue = req.header("x-csrf-token") || "";
  if (!cookieValue || cookieValue.length !== headerValue.length) throw new BlueArcHttpError(403, "คำขอไม่ผ่านการตรวจสอบความปลอดภัย กรุณารีเฟรชหน้าเว็บ", "CSRF_INVALID");
  const left = Buffer.from(cookieValue);
  const right = Buffer.from(headerValue);
  if (!timingSafeEqual(left, right)) throw new BlueArcHttpError(403, "คำขอไม่ผ่านการตรวจสอบความปลอดภัย กรุณารีเฟรชหน้าเว็บ", "CSRF_INVALID");
}

async function authFetch(path: string, init: RequestInit = {}) {
  const response = await fetch(`${getSupabaseUrl()}/auth/v1/${path}`, {
    ...init,
    headers: {
      apikey: publishableKey(),
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...(init.headers || {}),
    },
    signal: init.signal || AbortSignal.timeout(12000),
  });
  const payload = await response.json().catch(() => ({})) as Record<string, unknown>;
  return { response, payload };
}

export async function signUp(email: string, password: string, displayName?: string) {
  return authFetch("signup", {
    method: "POST",
    body: JSON.stringify({ email, password, data: { full_name: displayName || "" } }),
  });
}

export async function signIn(email: string, password: string) {
  return authFetch("token?grant_type=password", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export async function signOut(token: string) {
  if (!token) return;
  await authFetch("logout", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  }).catch(() => undefined);
}

async function getUserWithToken(token: string): Promise<SupabaseUser | null> {
  if (!token) return null;
  const { response, payload } = await authFetch("user", {
    method: "GET",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok || typeof payload.id !== "string" || typeof payload.email !== "string") return null;
  return payload as unknown as SupabaseUser;
}

export async function currentSupabaseUser(req: Request, res: ExpressResponse): Promise<SupabaseUser | null> {
  const cookies = getCookies(req);
  const token = accessToken(req);
  if (!token) return null;
  try {
    const user = await getUserWithToken(token);
    if (user) return user;
    const refreshToken = cookies[REFRESH_COOKIE];
    if (!refreshToken) {
      clearAuthSession(req, res);
      return null;
    }
    const { response, payload } = await authFetch("token?grant_type=refresh_token", {
      method: "POST",
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
    if (!response.ok) {
      clearAuthSession(req, res);
      return null;
    }
    const session = payload as AuthSession;
    setAuthSession(req, res, session);
    if (!session.access_token) return null;
    return session.user || await getUserWithToken(session.access_token);
  } catch {
    return null;
  }
}

export function isBlueArcAdmin(user: SupabaseUser) {
  const allowlisted = (process.env.BLUEARC_ADMIN_EMAIL || "").trim().toLowerCase();
  const allowedSet = new Set(["kapomtong121@gmail.com"]);
  if (allowlisted) {
    for (const em of allowlisted.split(",")) {
      const cleaned = em.trim().toLowerCase();
      if (cleaned) allowedSet.add(cleaned);
    }
  }
  const emailVerified = Boolean(user.email_confirmed_at || user.confirmed_at);
  return Boolean(emailVerified && allowedSet.has(user.email.toLowerCase()));
}

export async function rpc<T = unknown>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!/^bluearc_[a-z0-9_]+$/.test(name)) throw new Error("Invalid RPC name");
  const key = serviceKey();
  const supabaseUrl = getSupabaseUrl();
  let response: globalThis.Response;
  try {
    response = await fetch(`${supabaseUrl}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: {
        ...supabaseAuthHeaders(key),
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new BlueArcHttpError(503, "เชื่อมต่อฐานข้อมูลไม่สำเร็จ กรุณาลองใหม่ภายหลัง");
  }
  const payload = await response.json().catch(() => null) as unknown;
  if (!response.ok) {
    const record = payload && typeof payload === "object" ? payload as Record<string, unknown> : {};
    const databaseMessage = String(record.message || record.details || "");
    const map: [string, number, string][] = [
      ["IDEMPOTENCY_KEY_CONFLICT", 409, "รหัสคำขอนี้เคยใช้กับข้อมูลอื่นแล้ว กรุณาส่งคำขอใหม่"],
      ["GIFT_LINK_ALREADY_USED", 409, "ลิงก์ซองนี้ถูกใช้หรือกำลังตรวจสอบแล้ว"],
      ["INSUFFICIENT_BALANCE", 402, "ยอด Wallet ไม่เพียงพอ"],
      ["INSUFFICIENT_STOCK", 409, "สต็อกสินค้าไม่เพียงพอ กรุณารีเฟรชแล้วลองอีกครั้ง"],
      ["PRODUCT_NOT_AVAILABLE", 409, "สินค้านี้ไม่พร้อมจำหน่ายแล้ว"],
      ["PRODUCT_FULFILLMENT_UNAVAILABLE", 409, "สินค้าประเภทนี้ยังไม่มีระบบจัดส่งที่ยืนยันได้"],
      ["CATEGORY_HAS_PRODUCTS", 409, "หมวดหมู่นี้ยังมีสินค้า กรุณาย้ายสินค้าก่อนลบ"],
      ["INVALID_PHONE", 400, "รูปแบบเบอร์โทรศัพท์ไม่ถูกต้อง"],
      ["INVALID_CATEGORY_NAME", 400, "ชื่อหมวดหมู่ไม่ถูกต้อง"],
      ["INVALID_PRODUCT", 400, "ข้อมูลสินค้าไม่ถูกต้อง"],
      ["INVALID_STOCK", 400, "จำนวนสต็อกไม่ถูกต้อง"],
      ["CATEGORY_NOT_FOUND", 404, "ไม่พบหมวดหมู่"],
      ["PRODUCT_NOT_FOUND", 404, "ไม่พบสินค้า"],
      ["ORDER_NOT_FOUND", 404, "ไม่พบคำสั่งซื้อ"],
      ["ORDER_FINALIZED", 409, "ออเดอร์นี้ถูกปิดสถานะแล้ว"],
      ["INVALID_ORDER", 400, "ข้อมูลคำสั่งซื้อไม่ถูกต้อง"],
      ["INVALID_ORDER_STATUS", 400, "สถานะออเดอร์ไม่ถูกต้อง"],
    ];
    const matched = map.find(([marker]) => databaseMessage.includes(marker));
    if (matched) throw new BlueArcHttpError(matched[1], matched[2], matched[0]);
    if (response.status === 401 || response.status === 403) {
      throw new BlueArcHttpError(503, "คีย์ Supabase (SUPABASE_SECRET_KEY) ไม่ถูกต้องหรือไม่มีสิทธิ์เข้าถึง", "SUPABASE_AUTH_ERROR");
    }
    if (response.status === 404 || record.code === "PGRST202") {
      throw new BlueArcHttpError(503, "ไม่พบฟังก์ชันใน Supabase กรุณารัน migration ใน supabase/migrations", "SUPABASE_RPC_MISSING");
    }
    throw new BlueArcHttpError(500, "ระบบไม่สามารถบันทึกข้อมูลได้ กรุณาลองใหม่ภายหลัง");
  }
  return payload as T;
}

export async function bootstrapUser(user: SupabaseUser) {
  const displayName = user.user_metadata?.full_name || user.user_metadata?.name || null;
  return rpc("bluearc_user_bootstrap", {
    p_user_id: user.id,
    p_email: user.email,
    p_display_name: typeof displayName === "string" ? displayName : null,
  });
}

export function requireUser(user: SupabaseUser | null): SupabaseUser {
  if (!user) throw new BlueArcHttpError(401, "กรุณาเข้าสู่ระบบก่อนใช้งาน");
  return user;
}

export function requireAdmin(user: SupabaseUser | null): SupabaseUser {
  const verified = requireUser(user);
  if (!isBlueArcAdmin(verified)) throw new BlueArcHttpError(403, "บัญชีนี้ไม่มีสิทธิ์ Admin");
  return verified;
}

export function extractAccessToken(req: Request) {
  return accessToken(req);
}

export async function adminUpdateSupabaseUser(
  userId: string,
  attrs: { email?: string; password?: string; user_metadata?: Record<string, unknown> }
) {
  const key = serviceKey();
  const response = await fetch(`${getSupabaseUrl()}/auth/v1/admin/users/${encodeURIComponent(userId)}`, {
    method: "PUT",
    headers: {
      ...supabaseAuthHeaders(key),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(attrs),
    signal: AbortSignal.timeout(12000),
  });
  const payload = await response.json().catch(() => ({})) as Record<string, unknown>;
  if (!response.ok) {
    const msg = String(payload.msg || payload.message || payload.error_description || "ไม่สามารถอัปเดตบัญชีผู้ใช้ได้");
    throw new BlueArcHttpError(response.status >= 400 && response.status < 500 ? response.status : 500, msg);
  }
  return payload;
}
