import { createHash, randomUUID } from "node:crypto";
import { BlueArcHttpError, rpc } from "./supabase.js";

export type JsonRecord = Record<string, unknown>;

export interface StockPools {
  [targetKey: string]: string[];
}

export type PromoCodeType = "wallet_credit" | "discount_percent" | "discount_fixed" | "free_spin";

export interface PromoCodeRecord {
  id: string;
  code: string;
  type: PromoCodeType;
  value: number;
  maxUses: number;
  usedCount: number;
  perUserLimit: number;
  expiresAt: string | null;
  enabled: boolean;
  note: string;
  createdAt: string;
}

export interface CodeRedemptionRecord {
  id: string;
  code: string;
  userId: string;
  email: string;
  type: PromoCodeType;
  value: number;
  createdAt: string;
}

export interface NotificationConfig {
  discordWebhookUrl: string;
  notifyOrder: boolean;
  notifyTopup: boolean;
  notifyCode: boolean;
  notifyMiniGame: boolean;
  notifyLowStock: boolean;
}

export interface AdminNotificationItem {
  id: string;
  category: "order" | "topup" | "code" | "minigame" | "stock" | "system";
  title: string;
  detail: string;
  read: boolean;
  createdAt: string;
}

export interface UserDiscountRecord {
  percent: number;
  enabled: boolean;
  note?: string;
  updatedAt: string;
}

export interface EmailVerifyPerkConfig {
  enabled: boolean;
  rewardType: "wallet_credit" | "free_spin" | "discount_percent";
  value: number;
  note: string;
}

export interface EmailOtpRecord {
  otpHash?: string;
  code?: string;
  email: string;
  attempts?: number;
  expiresAt: string;
}

// Strict allowlist for public __* keys exposed by /catalog (any unlisted __* key is never leaked)
export const PUBLIC_SYSTEM_MEDIA_KEYS = new Set([
  "__theme",
  "__menus",
  "__miniGames",
  "__storeContact",
  "__hero",
  "__banners",
  "__announcement",
]);

export async function getAdminSettingsRaw(): Promise<{ truewalletPhone: string | null; media: JsonRecord }> {
  const data = await rpc<{ truewalletPhone?: string | null; media?: JsonRecord }>("bluearc_admin_get_settings");
  return {
    truewalletPhone: data?.truewalletPhone ?? null,
    media: data?.media && typeof data.media === "object" && !Array.isArray(data.media) ? data.media : {},
  };
}

export async function saveAdminSettingsRaw(phone: string | null, media: JsonRecord, actorId: string) {
  return rpc<{ truewalletPhone?: string | null; media?: JsonRecord }>("bluearc_admin_save_settings", {
    p_phone: phone || "",
    p_media: media,
    p_actor: actorId,
  });
}

export function sanitizePublicMedia(media: unknown): JsonRecord {
  if (!media || typeof media !== "object" || Array.isArray(media)) return {};
  const result: JsonRecord = {};
  for (const [key, value] of Object.entries(media as JsonRecord)) {
    if (!key.startsWith("__") || PUBLIC_SYSTEM_MEDIA_KEYS.has(key)) {
      result[key] = value;
    }
  }
  const pools = getStockPools(media as JsonRecord);
  const stockCounts: Record<string, number> = {};
  for (const [key, lines] of Object.entries(pools)) {
    stockCounts[key] = lines.length;
  }
  result.__stockCounts = stockCounts;
  const flash = getFlashSaleConfig(media as JsonRecord);
  if (flash.enabled) result.__publicFlashSale = flash;
  const vipCfg = getVipTiersConfig(media as JsonRecord);
  if (vipCfg.enabled) result.__publicVipTiers = vipCfg;
  const refCfg = getReferralConfig(media as JsonRecord);
  result.__publicReferral = { enabled: refCfg.enabled, commissionPercent: refCfg.commissionPercent, welcomeBonus: refCfg.welcomeBonus };
  const revs = getReviews(media as JsonRecord);
  const reviewSummary: Record<string, { avg: number; count: number; items: ReviewRecord[] }> = {};
  for (const r of revs) {
    if (!reviewSummary[r.productId]) reviewSummary[r.productId] = { avg: 0, count: 0, items: [] };
    reviewSummary[r.productId].items.push(r);
  }
  for (const pid of Object.keys(reviewSummary)) {
    const arr = reviewSummary[pid].items;
    const sum = arr.reduce((s, x) => s + x.rating, 0);
    reviewSummary[pid] = {
      avg: Math.round((sum / arr.length) * 10) / 10,
      count: arr.length,
      items: arr.slice(0, 8),
    };
  }
  result.__publicReviews = reviewSummary;
  return result;
}

export function getStockPools(media: JsonRecord): StockPools {
  const raw = media.__stockPools;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const pools: StockPools = {};
  for (const [key, val] of Object.entries(raw as JsonRecord)) {
    if (Array.isArray(val)) {
      pools[key] = val.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
    }
  }
  return pools;
}

export function getCodes(media: JsonRecord): PromoCodeRecord[] {
  const raw = media.__codes;
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is PromoCodeRecord => Boolean(item && typeof item === "object" && typeof (item as PromoCodeRecord).code === "string"));
}

export function getCodeRedemptions(media: JsonRecord): CodeRedemptionRecord[] {
  const raw = media.__codeRedemptions;
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is CodeRedemptionRecord => Boolean(item && typeof item === "object"));
}

export function getFreeSpinsMap(media: JsonRecord): Record<string, number> {
  const raw = media.__freeSpins;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const map: Record<string, number> = {};
  for (const [uid, count] of Object.entries(raw as JsonRecord)) {
    const num = Number(count);
    if (Number.isFinite(num) && num > 0) map[uid] = Math.floor(num);
  }
  return map;
}


export function getUserDiscounts(media: JsonRecord): Record<string, UserDiscountRecord> {
  const raw = media.__userDiscounts;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const result: Record<string, UserDiscountRecord> = {};
  for (const [uid, val] of Object.entries(raw as JsonRecord)) {
    if (!val || typeof val !== "object" || Array.isArray(val)) continue;
    const obj = val as JsonRecord;
    const percent = Number(obj.percent);
    if (!Number.isFinite(percent) || percent < 0 || percent > 90) continue;
    result[uid] = {
      percent: Math.round(percent * 100) / 100,
      enabled: obj.enabled !== false,
      note: typeof obj.note === "string" ? obj.note : "",
      updatedAt: typeof obj.updatedAt === "string" ? obj.updatedAt : new Date().toISOString(),
    };
  }
  return result;
}

export function getNotificationConfig(media: JsonRecord): NotificationConfig {
  const raw = media.__notificationConfig;
  const obj = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as JsonRecord : {};
  return {
    discordWebhookUrl: typeof obj.discordWebhookUrl === "string" ? obj.discordWebhookUrl.trim() : "",
    notifyOrder: obj.notifyOrder !== false,
    notifyTopup: obj.notifyTopup !== false,
    notifyCode: obj.notifyCode !== false,
    notifyMiniGame: obj.notifyMiniGame !== false,
    notifyLowStock: obj.notifyLowStock !== false,
  };
}

export function getNotifications(media: JsonRecord): AdminNotificationItem[] {
  const raw = media.__notifications;
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is AdminNotificationItem => Boolean(item && typeof item === "object"));
}

export async function sendDiscordWebhook(webhookUrl: string, title: string, description: string, color = 0x168ce0) {
  if (!webhookUrl || !/^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\//i.test(webhookUrl)) return false;
  try {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        embeds: [{
          title,
          description,
          color,
          footer: { text: "BlueArc Digital Store" },
          timestamp: new Date().toISOString(),
        }],
      }),
      signal: AbortSignal.timeout(5000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export function appendNotification(
  media: JsonRecord,
  item: Omit<AdminNotificationItem, "id" | "read" | "createdAt">,
): { nextMedia: JsonRecord; created: AdminNotificationItem } {
  const existing = getNotifications(media);
  const created: AdminNotificationItem = {
    id: randomUUID(),
    ...item,
    read: false,
    createdAt: new Date().toISOString(),
  };
  const nextList = [created, ...existing].slice(0, 80);
  return {
    nextMedia: { ...media, __notifications: nextList },
    created,
  };
}

export async function notifyEvent(
  phone: string | null,
  media: JsonRecord,
  actorId: string,
  event: {
    category: AdminNotificationItem["category"];
    title: string;
    detail: string;
    color?: number;
  },
) {
  const config = getNotificationConfig(media);
  const { nextMedia } = appendNotification(media, {
    category: event.category,
    title: event.title,
    detail: event.detail,
  });
  try {
    await saveAdminSettingsRaw(phone, nextMedia, actorId);
  } catch (err) {
    console.error("[notifyEvent] Failed to persist notification:", err instanceof Error ? err.message : err);
  }

  const shouldSendDiscord =
    (event.category === "order" && config.notifyOrder) ||
    (event.category === "topup" && config.notifyTopup) ||
    (event.category === "code" && config.notifyCode) ||
    (event.category === "minigame" && config.notifyMiniGame) ||
    (event.category === "stock" && config.notifyLowStock) ||
    event.category === "system";

  if (shouldSendDiscord && config.discordWebhookUrl) {
    void sendDiscordWebhook(config.discordWebhookUrl, event.title, event.detail, event.color);
  }
  return nextMedia;
}

export async function creditWalletSafe(
  userId: string,
  amount: number,
  description: string,
  refType: string,
  refId: string,
  idempotencyKey?: string,
) {
  const cleanAmount = Math.round(amount * 100) / 100;
  if (cleanAmount <= 0) return null;
  const payload: Record<string, unknown> = {
    p_user_id: userId,
    p_amount: cleanAmount,
    p_direction: "credit",
    p_description: description,
    p_ref_type: refType,
    p_ref_id: refId,
  };
  if (idempotencyKey) payload.p_idempotency_key = idempotencyKey;
  try {
    return await rpc<{ balance: number }>("bluearc_wallet_adjust", payload);
  } catch (error) {
    if (error instanceof BlueArcHttpError && error.code === "SUPABASE_RPC_MISSING") {
      const requestKey = randomUUID();
      const syntheticHash = createHash("sha256").update(`${refType}:${refId}:${userId}:${requestKey}`).digest("hex");
      const attempt = await rpc<{ id: string }>("bluearc_topup_start", {
        p_user_id: userId,
        p_request_key: requestKey,
        p_gift_link_hash: syntheticHash,
      });
      await rpc("bluearc_topup_record_success", {
        p_topup_id: attempt.id,
        p_amount: cleanAmount,
        p_message: description,
      });
      return rpc<{ amount: number; balance: number }>("bluearc_topup_finish", {
        p_topup_id: attempt.id,
        p_amount: cleanAmount,
        p_message: description,
      });
    }
    throw error;
  }
}

export async function debitWalletSafe(
  userId: string,
  amount: number,
  description: string,
  refType: string,
  refId: string,
  idempotencyKey?: string,
) {
  const cleanAmount = Math.round(amount * 100) / 100;
  if (cleanAmount <= 0) return null;
  const payload: Record<string, unknown> = {
    p_user_id: userId,
    p_amount: cleanAmount,
    p_direction: "debit",
    p_description: description,
    p_ref_type: refType,
    p_ref_id: refId,
  };
  if (idempotencyKey) payload.p_idempotency_key = idempotencyKey;
  try {
    return await rpc<{ balance: number }>("bluearc_wallet_adjust", payload);
  } catch (error) {
    if (error instanceof BlueArcHttpError && error.code === "SUPABASE_RPC_MISSING") {
      throw new BlueArcHttpError(503, "กรุณารัน migration ล่าสุดใน Supabase เพื่อเปิดใช้งานการตัด Wallet สำหรับมินิเกม", "SUPABASE_RPC_MISSING");
    }
    throw error;
  }
}

export function getEmailVerifyPerk(media: JsonRecord): EmailVerifyPerkConfig {
  const raw = media.__emailVerifyPerk;
  const obj = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as JsonRecord : {};
  const rewardType = obj.rewardType === "free_spin" || obj.rewardType === "discount_percent" ? obj.rewardType : "wallet_credit";
  const valueNum = Number(obj.value);
  return {
    enabled: obj.enabled === true,
    rewardType,
    value: Number.isFinite(valueNum) && valueNum > 0 ? Math.round(valueNum * 100) / 100 : 10,
    note: typeof obj.note === "string" ? obj.note : "",
  };
}

export function formatEmailVerifyPerkSummary(perk: EmailVerifyPerkConfig): string {
  if (!perk.enabled || perk.value <= 0) return "";
  if (perk.rewardType === "wallet_credit") return `รับเครดิตเข้ากระเป๋าฟรี ${perk.value} บาท`;
  if (perk.rewardType === "free_spin") return `รับสิทธิ์สุ่มมินิเกมฟรี ${Math.floor(perk.value)} ครั้ง`;
  return `รับส่วนลดทั้งร้านถาวร ${Math.min(90, perk.value)}%`;
}

export function getEmailOtps(media: JsonRecord): Record<string, EmailOtpRecord> {
  const raw = media.__emailOtps;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const map: Record<string, EmailOtpRecord> = {};
  for (const [uid, val] of Object.entries(raw as JsonRecord)) {
    if (!val || typeof val !== "object" || Array.isArray(val)) continue;
    const obj = val as JsonRecord;
    if (
      (typeof obj.otpHash === "string" || typeof obj.code === "string") &&
      typeof obj.email === "string" &&
      typeof obj.expiresAt === "string"
    ) {
      map[uid] = {
        otpHash: typeof obj.otpHash === "string" ? obj.otpHash : undefined,
        code: typeof obj.code === "string" ? obj.code : undefined,
        email: obj.email,
        attempts: typeof obj.attempts === "number" ? obj.attempts : 0,
        expiresAt: obj.expiresAt,
      };
    }
  }
  return map;
}

export function getVerifiedEmails(media: JsonRecord): Record<string, { email: string; verifiedAt: string }> {
  const raw = media.__verifiedEmails;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const map: Record<string, { email: string; verifiedAt: string }> = {};
  for (const [uid, val] of Object.entries(raw as JsonRecord)) {
    if (!val || typeof val !== "object" || Array.isArray(val)) continue;
    const obj = val as JsonRecord;
    if (typeof obj.email === "string" && typeof obj.verifiedAt === "string") {
      map[uid] = { email: obj.email, verifiedAt: obj.verifiedAt };
    }
  }
  return map;
}

export interface AiConfigRecord {
  apiKey?: string;
  baseUrl: string;
  model: string;
}

export interface AiSnapshotRecord {
  id: string;
  createdAt: string;
  summary: string;
  truewalletPhone: string | null;
  media: JsonRecord;
  products: Array<Record<string, unknown>>;
  categories: Array<Record<string, unknown>>;
}

export const DEFAULT_AI_BASE_URL = "https://api.maxplus-ai.cc/chinese-specials-premium/v1/chat/completions";
export const DEFAULT_AI_MODEL = "deepseek-v4.1-flash";
export const DEFAULT_AI_API_KEY = process.env.BLUEARC_AI_API_KEY || "ccsk-562c4855edc813cbdb285db26b432c4feb3665a88f32d7982c55a6bec190303b";

export function getAiConfig(media: JsonRecord): AiConfigRecord {
  const raw = media.__aiConfig;
  const obj = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as JsonRecord : {};
  return {
    apiKey: typeof obj.apiKey === "string" && obj.apiKey.trim() ? obj.apiKey.trim() : undefined,
    baseUrl: typeof obj.baseUrl === "string" && obj.baseUrl.trim() ? obj.baseUrl.trim() : DEFAULT_AI_BASE_URL,
    model: typeof obj.model === "string" && obj.model.trim() ? obj.model.trim() : DEFAULT_AI_MODEL,
  };
}

export function getAiSnapshots(media: JsonRecord): AiSnapshotRecord[] {
  const raw = media.__aiSnapshots;
  if (!Array.isArray(raw)) return [];
  return raw.filter((x): x is AiSnapshotRecord => Boolean(x && typeof x === "object" && typeof (x as AiSnapshotRecord).id === "string"));
}

export interface VipTierItem {
  id: string;
  name: string;
  minSpend: number;
  discountPercent: number;
  freeSpinsBonus: number;
  badgeColor: string;
  icon: string;
  perksNote: string;
}

export interface VipTiersConfig {
  enabled: boolean;
  tiers: VipTierItem[];
}

export interface FlashSaleItem {
  productId: string;
  discountPercent: number;
}

export interface FlashSaleConfig {
  enabled: boolean;
  title: string;
  endsAt: string | null;
  accentColor: string;
  items: FlashSaleItem[];
}

export interface ReferralConfig {
  enabled: boolean;
  commissionPercent: number;
  welcomeBonus: number;
  note: string;
}

export interface ReferralsStore {
  codes: Record<string, string>;
  referredBy: Record<string, string>;
  stats: Record<string, { count: number; totalEarned: number }>;
}

export interface SupportTicketRecord {
  id: string;
  orderId: string;
  orderNumber: string;
  userId: string;
  email: string;
  subject: string;
  message: string;
  status: "open" | "investigating" | "resolved" | "rejected";
  adminReply: string;
  replacementCode: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReviewRecord {
  id: string;
  productId: string;
  userId: string;
  buyerName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export const defaultVipTiers: VipTierItem[] = [
  { id: "silver", name: "Silver Member", minSpend: 300, discountPercent: 3, freeSpinsBonus: 1, badgeColor: "#64748b", icon: "/ranks/rank-silver.png", perksNote: "ลดทั้งร้าน 3% ทุกออเดอร์" },
  { id: "gold", name: "Gold VIP", minSpend: 1000, discountPercent: 7, freeSpinsBonus: 3, badgeColor: "#f59e0b", icon: "/ranks/rank-gold.png", perksNote: "ลดทั้งร้าน 7% + สิทธิ์พิเศษ" },
  { id: "diamond", name: "Diamond Elite", minSpend: 3000, discountPercent: 12, freeSpinsBonus: 5, badgeColor: "#0ea5e9", icon: "/ranks/rank-diamond.png", perksNote: "ลดทั้งร้าน 12% สูงสุด" },
];

export function getVipTiersConfig(media: JsonRecord): VipTiersConfig {
  const raw = media.__vipTiersConfig;
  const obj = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as JsonRecord : {};
  const tiersRaw = Array.isArray(obj.tiers) ? obj.tiers : defaultVipTiers;
  const tiers: VipTierItem[] = tiersRaw
    .filter((t): t is JsonRecord => Boolean(t && typeof t === "object"))
    .map((t, idx) => ({
      id: typeof t.id === "string" && t.id ? t.id : `tier-${idx + 1}`,
      name: typeof t.name === "string" && t.name ? t.name : `VIP ${idx + 1}`,
      minSpend: Math.max(0, Number(t.minSpend ?? 0)),
      discountPercent: Math.max(0, Math.min(90, Number(t.discountPercent ?? 0))),
      freeSpinsBonus: Math.max(0, Math.floor(Number(t.freeSpinsBonus ?? 0))),
      badgeColor: typeof t.badgeColor === "string" && /^#[0-9a-fA-F]{6}$/.test(t.badgeColor) ? t.badgeColor : "#0ea5e9",
      icon: typeof t.icon === "string" && t.icon ? t.icon : "⭐",
      perksNote: typeof t.perksNote === "string" ? t.perksNote : "",
    }))
    .sort((a, b) => a.minSpend - b.minSpend);
  return {
    enabled: obj.enabled !== false,
    tiers: tiers.length > 0 ? tiers : defaultVipTiers,
  };
}

export function getFlashSaleConfig(media: JsonRecord): FlashSaleConfig {
  const raw = media.__flashSale;
  const obj = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as JsonRecord : {};
  const itemsRaw = Array.isArray(obj.items) ? obj.items : [];
  const items: FlashSaleItem[] = itemsRaw
    .filter((x): x is JsonRecord => Boolean(x && typeof x === "object" && typeof (x as JsonRecord).productId === "string"))
    .map((x) => ({
      productId: String(x.productId),
      discountPercent: Math.max(1, Math.min(90, Number(x.discountPercent ?? 10))),
    }));
  return {
    enabled: obj.enabled === true,
    title: typeof obj.title === "string" && obj.title.trim() ? obj.title : "⚡ FLASH SALE ดีลเดือดจำกัดเวลา",
    endsAt: typeof obj.endsAt === "string" && obj.endsAt.trim() ? obj.endsAt : null,
    accentColor: typeof obj.accentColor === "string" && /^#[0-9a-fA-F]{6}$/.test(obj.accentColor) ? obj.accentColor : "#f97316",
    items,
  };
}

export function getReferralConfig(media: JsonRecord): ReferralConfig {
  const raw = media.__referralConfig;
  const obj = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as JsonRecord : {};
  return {
    enabled: obj.enabled === true,
    commissionPercent: Math.max(0, Math.min(50, Number(obj.commissionPercent ?? 5))),
    welcomeBonus: Math.max(0, Math.min(500, Number(obj.welcomeBonus ?? 10))),
    note: typeof obj.note === "string" ? obj.note : "ชวนเพื่อนสมัครและกรอกโค้ด รับค่าคอมฯ เข้ากระเป๋าทุกออเดอร์",
  };
}

export function getReferralsStore(media: JsonRecord): ReferralsStore {
  const raw = media.__referrals;
  const obj = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as JsonRecord : {};
  const codes: Record<string, string> = {};
  if (obj.codes && typeof obj.codes === "object") {
    for (const [k, v] of Object.entries(obj.codes as JsonRecord)) {
      if (typeof v === "string") codes[k] = v;
    }
  }
  const referredBy: Record<string, string> = {};
  if (obj.referredBy && typeof obj.referredBy === "object") {
    for (const [k, v] of Object.entries(obj.referredBy as JsonRecord)) {
      if (typeof v === "string") referredBy[k] = v;
    }
  }
  const stats: Record<string, { count: number; totalEarned: number }> = {};
  if (obj.stats && typeof obj.stats === "object") {
    for (const [k, v] of Object.entries(obj.stats as JsonRecord)) {
      if (v && typeof v === "object") {
        const s = v as JsonRecord;
        stats[k] = { count: Number(s.count ?? 0), totalEarned: Number(s.totalEarned ?? 0) };
      }
    }
  }
  return { codes, referredBy, stats };
}

export function getTickets(media: JsonRecord): SupportTicketRecord[] {
  const raw = media.__tickets;
  if (!Array.isArray(raw)) return [];
  return raw.filter((t): t is SupportTicketRecord => Boolean(t && typeof t === "object" && typeof (t as SupportTicketRecord).id === "string"));
}

export function getReviews(media: JsonRecord): ReviewRecord[] {
  const raw = media.__reviews;
  if (!Array.isArray(raw)) return [];
  return raw.filter((r): r is ReviewRecord => Boolean(r && typeof r === "object" && typeof (r as ReviewRecord).id === "string"));
}

export async function atomicRedeemPromoCode(userId: string, email: string, code: string) {
  return rpc<{
    type: PromoCodeType;
    value: number;
    code: string;
    newBalance: number | null;
    freeSpins: number | null;
    discountOnly: boolean;
  }>("bluearc_redeem_promo_code", {
    p_user_id: userId,
    p_email: email,
    p_code: code,
  });
}

export async function atomicConsumeFreeSpin(userId: string) {
  return rpc<{ used: boolean; remaining: number }>("bluearc_consume_free_spin", {
    p_user_id: userId,
  });
}

export async function atomicClaimStockItems(productId: string, quantity: number, orderId?: string) {
  return rpc<{ claimed: string[]; remaining: number }>("bluearc_claim_stock_items", {
    p_product_id: productId,
    p_quantity: quantity,
    p_order_id: orderId ?? null,
  });
}
