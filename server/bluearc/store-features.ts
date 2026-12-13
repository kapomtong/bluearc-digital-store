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
  code: string;
  email: string;
  expiresAt: string;
}

const PRIVATE_MEDIA_KEYS = new Set([
  "__stockPools",
  "__codes",
  "__codeRedemptions",
  "__freeSpins",
  "__notifications",
  "__notificationConfig",
  "__userDiscounts",
  "__emailVerifyPerk",
  "__emailOtps",
  "__verifiedEmails",
  "__aiSnapshots",
  "__aiConfig",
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
    if (!PRIVATE_MEDIA_KEYS.has(key)) {
      result[key] = value;
    }
  }
  const pools = getStockPools(media as JsonRecord);
  const stockCounts: Record<string, number> = {};
  for (const [key, lines] of Object.entries(pools)) {
    stockCounts[key] = lines.length;
  }
  result.__stockCounts = stockCounts;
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
  await saveAdminSettingsRaw(phone, nextMedia, actorId).catch(() => undefined);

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

export async function creditWalletSafe(userId: string, amount: number, description: string, refType: string, refId: string) {
  const cleanAmount = Math.round(amount * 100) / 100;
  if (cleanAmount <= 0) return null;
  try {
    return await rpc<{ balance: number }>("bluearc_wallet_adjust", {
      p_user_id: userId,
      p_amount: cleanAmount,
      p_direction: "credit",
      p_description: description,
      p_ref_type: refType,
      p_ref_id: refId,
    });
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

export async function debitWalletSafe(userId: string, amount: number, description: string, refType: string, refId: string) {
  const cleanAmount = Math.round(amount * 100) / 100;
  if (cleanAmount <= 0) return null;
  try {
    return await rpc<{ balance: number }>("bluearc_wallet_adjust", {
      p_user_id: userId,
      p_amount: cleanAmount,
      p_direction: "debit",
      p_description: description,
      p_ref_type: refType,
      p_ref_id: refId,
    });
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
    if (typeof obj.code === "string" && typeof obj.email === "string" && typeof obj.expiresAt === "string") {
      map[uid] = { code: obj.code, email: obj.email, expiresAt: obj.expiresAt };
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
export const DEFAULT_AI_MODEL = "deepseek-v4.1-flash-1017";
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
