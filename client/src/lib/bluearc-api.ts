export type ApiErrorBody = { error?: string; code?: string; status?: string; message?: string; [key: string]: unknown };

export class BlueArcApiError extends Error {
  constructor(message: string, public status: number, public code?: string, public payload?: ApiErrorBody) {
    super(message);
    this.name = "BlueArcApiError";
  }
}

export interface BlueArcUser {
  id: string;
  email: string;
  displayName: string;
}

export interface BlueArcCategory {
  id: string;
  slug: string;
  name: string;
  description?: string | null;
  bannerUrl?: string | null;
  sortOrder: number;
  isActive?: boolean;
}

export interface BlueArcProduct {
  id: string;
  sku: string;
  title: string;
  shortName: string;
  type: string;
  categoryId: string | null;
  category: string;
  price: number;
  oldPrice?: number | null;
  stock?: number | null;
  stockMode: "tracked" | "unlimited";
  imageUrl?: string | null;
  tone: "mint" | "coral" | "amber" | "blue" | "lavender" | "sand";
  icon: string;
  badge?: string | null;
  sold: string;
  rating: string;
  deliverySpeed: string;
  description: string;
  highlights: string[];
  requiresUid: boolean;
  uidLabel?: string | null;
  serverLabel?: string | null;
  productType: "digital" | "game_topup" | "wallet" | "angpao" | "mini_game";
  isFeatured: boolean;
  isActive?: boolean;
  sortOrder?: number;
}

export interface BlueArcOrderItem {
  productId?: string | null;
  title: string;
  sku?: string;
  quantity: number;
  unitPrice: number;
  metadata?: Record<string, unknown>;
}

export interface BlueArcOrder {
  id: string;
  orderNumber: string;
  status: "pending" | "paid" | "processing" | "completed" | "failed" | "cancelled" | "refunded" | string;
  total: number;
  paymentMethod?: string | null;
  fulfillmentNote?: string | null;
  createdAt: string;
  items: BlueArcOrderItem[];
  email?: string;
  userId?: string;
}

export interface WalletLedgerEntry {
  id: string;
  direction: "credit" | "debit";
  amount: number;
  description: string;
  referenceType: string;
  referenceId: string;
  createdAt: string;
}

export interface WalletView {
  balance: number;
  history: WalletLedgerEntry[];
}

export interface StoreCatalog {
  categories: BlueArcCategory[];
  products: BlueArcProduct[];
  media: Record<string, unknown>;
}

export interface AdminSummary {
  grossSales: number;
  orders: number;
  processingOrders: number;
  walletCredits: number;
  members: number;
  activeProducts: number;
  lowStock: number;
  ordersRecent: number;
}

export interface AdminSettings {
  truewalletPhone: string | null;
  media: Record<string, unknown>;
}

export interface PersonalDiscount {
  percent: number;
  note?: string;
}

export interface EmailVerifyPerk {
  enabled: boolean;
  rewardType: "wallet_credit" | "free_spin" | "discount_percent";
  value: number;
  note?: string;
  summary?: string;
}


export interface AiSnapshotSummary {
  id: string;
  createdAt: string;
  summary: string;
  productCount?: number;
  categoryCount?: number;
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

export interface UserVipStatus {
  enabled: boolean;
  totalSpent: number;
  currentTier: VipTierItem | null;
  nextTier: VipTierItem | null;
  progressPercent: number;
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

export interface ReferralMeView {
  config: ReferralConfig;
  myCode: string;
  referredBy: boolean;
  invitedCount: number;
  totalEarned: number;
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

export interface AiAssistantConfigView {
  model: string;
  baseUrl: string;
  hasCustomKey: boolean;
}

export interface AiActionLog {
  tool: string;
  summary: string;
  mutated: boolean;
}

export interface StorePulse {
  memberCount: number;
  soldCount: number;
  recentPurchases: Array<{
    id: string;
    buyer: string;
    title: string;
    quantity: number;
    createdAt: string;
  }>;
}

export interface AdminMember {
  userId: string;
  email: string;
  displayName: string | null;
  balance: number;
  createdAt: string;
  discountPercent?: number;
  discountEnabled?: boolean;
  discountNote?: string;
}

export interface AdminTopup {
  id: string;
  email: string | null;
  status: "processing" | "success" | "error" | "unknown";
  amount: number | null;
  message: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminAuditEntry {
  id: string;
  actorEmail: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  details: Record<string, unknown>;
  createdAt: string;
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

export interface MiniGamePlayResult {
  prize: { id: string; label: string; chance: number; rewardNote?: string; imageUrl?: string };
  deliveredItem: string | null;
  usedFreeSpin: boolean;
  remainingFreeSpins: number;
  newBalance: number | null;
}

let csrfToken: string | null = null;

async function readPayload<T>(response: Response): Promise<T> {
  const payload = await response.json().catch(() => ({})) as ApiErrorBody;
  if (!response.ok) {
    const message = typeof payload.error === "string" ? payload.error : `ระบบไม่สามารถดำเนินการได้ (HTTP ${response.status})`;
    throw new BlueArcApiError(message, response.status, typeof payload.code === "string" ? payload.code : undefined, payload);
  }
  return payload as T;
}

async function getCsrfToken(force = false): Promise<string> {
  if (!force && csrfToken) return csrfToken;
  const response = await fetch("/api/bluearc/auth/csrf", {
    method: "GET",
    credentials: "same-origin",
    cache: "no-store",
    headers: { Accept: "application/json" },
  });
  const payload = await readPayload<{ csrfToken: string }>(response);
  if (!payload.csrfToken) throw new BlueArcApiError("เริ่มต้นการตรวจสอบความปลอดภัยไม่สำเร็จ", 503);
  csrfToken = payload.csrfToken;
  return csrfToken;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method || "GET").toUpperCase();
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (init.body !== undefined && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    headers.set("X-CSRF-Token", await getCsrfToken());
  }
  const response = await fetch(`/api/bluearc${path}`, {
    ...init,
    method,
    headers,
    credentials: "same-origin",
    cache: "no-store",
  });
  if (response.status === 403) csrfToken = null;
  return readPayload<T>(response);
}

export const bluearcApi = {
  getMe: () => request<{ user: BlueArcUser | null; isAdmin: boolean; personalDiscount?: PersonalDiscount | null; emailVerified?: boolean; emailVerifyPerk?: EmailVerifyPerk | null; vipStatus?: UserVipStatus | null }>("/auth/me"),
  updateProfile: (input: { displayName?: string; email?: string; currentPassword?: string; newPassword?: string }) => request<{ user: BlueArcUser }>("/auth/profile", { method: "PATCH", body: JSON.stringify(input) }),
  sendEmailOtp: () => request<{ sent: boolean; provider: string; expiresAt: string; previewOtp?: string; previewHtml?: string; message: string }>("/auth/email-otp/send", { method: "POST", body: "{}" }),
  verifyEmailOtp: (otp: string) => request<{ verified: boolean; grantedSummary?: string; emailVerified: boolean }>("/auth/email-otp/verify", { method: "POST", body: JSON.stringify({ otp }) }),
  getStorePulse: () => request<StorePulse>("/store-pulse"),
  signUp: (email: string, password: string, displayName: string) => request<{ user: BlueArcUser | null; confirmationRequired: boolean; message?: string }>("/auth/signup", { method: "POST", body: JSON.stringify({ email, password, displayName }) }),
  signIn: (email: string, password: string) => request<{ user: BlueArcUser; isAdmin: boolean }>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  signOut: async () => {
    const result = await request<{ ok: boolean }>("/auth/logout", { method: "POST", body: "{}" });
    csrfToken = null;
    return result;
  },
  getCatalog: () => request<StoreCatalog>("/catalog"),
  getWallet: () => request<WalletView>("/wallet"),
  getOrders: () => request<BlueArcOrder[]>("/orders"),
  checkout: (input: { productId: string; quantity: number; requestKey: string; targetAccount?: string; targetServer?: string; promoCode?: string }) => request<{ order: BlueArcOrder; discountCashback?: number; vipDiscount?: number }>("/orders/checkout", { method: "POST", body: JSON.stringify(input) }),
  redeemCode: (code: string) => request<{ type: PromoCodeType; value: number; code: string; newBalance?: number | null; freeSpins?: number | null; message: string }>("/codes/redeem", { method: "POST", body: JSON.stringify({ code }) }),
  getMiniGameStatus: () => request<{ freeSpins: number }>("/minigames/status"),
  playMiniGame: (gameId: string) => request<MiniGamePlayResult>("/minigames/play", { method: "POST", body: JSON.stringify({ gameId }) }),
  topUpTrueMoney: (giftLink: string, requestKey: string) => request<{ status: "success" | "processing" | "unknown"; amount?: number; balance?: number; reused?: boolean; message?: string }>("/wallet/truewallet", { method: "POST", body: JSON.stringify({ giftLink, requestKey }) }),
  getReferralMe: () => request<ReferralMeView>("/referral/me"),
  applyReferralCode: (code: string) => request<{ ok: boolean; welcomeBonus: number }>("/referral/apply", { method: "POST", body: JSON.stringify({ code }) }),
  getTickets: () => request<{ tickets: SupportTicketRecord[] }>("/tickets"),
  createTicket: (input: { orderId: string; orderNumber: string; subject: string; message: string }) => request<{ ticket: SupportTicketRecord }>("/tickets", { method: "POST", body: JSON.stringify(input) }),
  createReview: (input: { productId: string; rating: number; comment: string }) => request<{ review: ReviewRecord }>("/reviews", { method: "POST", body: JSON.stringify(input) }),
  admin: {
    summary: () => request<AdminSummary>("/admin/summary"),
    products: () => request<BlueArcProduct[]>("/admin/products"),
    saveProduct: (product: Partial<BlueArcProduct> & Record<string, unknown>) => request<BlueArcProduct>("/admin/products", { method: "POST", body: JSON.stringify(product) }),
    deleteProduct: (id: string) => request<{ deleted: boolean; archived: boolean; id: string }>(`/admin/products/${encodeURIComponent(id)}`, { method: "DELETE", body: "{}" }),
    categories: () => request<BlueArcCategory[]>("/admin/categories"),
    saveCategory: (category: Partial<BlueArcCategory> & Record<string, unknown>) => request<BlueArcCategory>("/admin/categories", { method: "POST", body: JSON.stringify(category) }),
    deleteCategory: (id: string) => request<{ deleted: boolean; id: string }>(`/admin/categories/${encodeURIComponent(id)}`, { method: "DELETE", body: "{}" }),
    settings: () => request<AdminSettings>("/admin/settings"),
    saveSettings: (settings: Partial<AdminSettings>) => request<AdminSettings>("/admin/settings", { method: "PUT", body: JSON.stringify(settings) }),
    uploadAsset: (input: { slot: string; preset: string; dataUrl: string; dimensions: { width: number; height: number }; crop: Record<string, number> }) => request<{ asset: { slot: string; url: string; aspectRatio: string; width: number; height: number } }>("/admin/assets", { method: "POST", body: JSON.stringify(input) }),
    orders: () => request<BlueArcOrder[]>("/admin/orders"),
    updateOrder: (id: string, status: string, fulfillmentNote: string) => request<{ id: string; status: string }>(`/admin/orders/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ status, fulfillmentNote }) }),
    members: () => request<AdminMember[]>("/admin/members"),
    updateMember: (userId: string, body: {
      displayName?: string;
      email?: string;
      newPassword?: string;
      balanceMode?: "none" | "add" | "deduct" | "set";
      balanceAmount?: number;
      balanceNote?: string;
      discountPercent?: number;
      discountEnabled?: boolean;
      discountNote?: string;
    }) => request<{ members: AdminMember[] }>(`/admin/members/${encodeURIComponent(userId)}`, { method: "PATCH", body: JSON.stringify(body) }),
    bulkDiscount: (body: { userIds: string[]; percent: number; enabled: boolean; note?: string }) => request<{ members: AdminMember[] }>("/admin/members/bulk-discount", { method: "POST", body: JSON.stringify(body) }),
    topups: () => request<AdminTopup[]>("/admin/topups"),
    reconcileTopup: (id: string, resolution: "success" | "error", amount: number | null, note: string) => request<{ status: string; amount?: number; id?: string }>(`/admin/topups/${encodeURIComponent(id)}/reconcile`, { method: "PATCH", body: JSON.stringify({ resolution, amount, note }) }),
    audit: () => request<AdminAuditEntry[]>("/admin/audit"),
    stock: () => request<{ pools: Record<string, string[]> }>("/admin/stock"),
    saveStock: (targetKey: string, lines: string[]) => request<{ pools: Record<string, string[]> }>("/admin/stock", { method: "PUT", body: JSON.stringify({ targetKey, lines }) }),
    codes: () => request<{ codes: PromoCodeRecord[]; redemptions: CodeRedemptionRecord[] }>("/admin/codes"),
    saveCode: (payload: Partial<PromoCodeRecord>) => request<{ codes: PromoCodeRecord[] }>("/admin/codes", { method: "POST", body: JSON.stringify(payload) }),
    deleteCode: (id: string) => request<{ codes: PromoCodeRecord[] }>(`/admin/codes/${encodeURIComponent(id)}`, { method: "DELETE", body: "{}" }),
    notifications: () => request<{ config: NotificationConfig; notifications: AdminNotificationItem[] }>("/admin/notifications"),
    saveNotifications: (config: NotificationConfig) => request<{ config: NotificationConfig }>("/admin/notifications", { method: "PUT", body: JSON.stringify(config) }),
    testNotification: (discordWebhookUrl: string) => request<{ ok: boolean }>("/admin/notifications/test", { method: "POST", body: JSON.stringify({ discordWebhookUrl }) }),
    markNotificationsRead: (clear = false) => request<{ notifications: AdminNotificationItem[] }>("/admin/notifications/read", { method: "POST", body: JSON.stringify({ clear }) }),
    emailVerifyPerk: () => request<{ perk: EmailVerifyPerk }>("/admin/email-verify-perk"),
    saveEmailVerifyPerk: (perk: EmailVerifyPerk) => request<{ perk: EmailVerifyPerk }>("/admin/email-verify-perk", { method: "PUT", body: JSON.stringify(perk) }),
    aiState: () => request<{ config: AiAssistantConfigView; snapshots: AiSnapshotSummary[] }>("/admin/ai/state"),
    aiSaveConfig: (body: { model?: string; baseUrl?: string; apiKey?: string }) => request<{ config: AiAssistantConfigView }>("/admin/ai/config", { method: "PUT", body: JSON.stringify(body) }),
    aiChat: (messages: Array<{ role: "user" | "assistant"; content: string }>) => request<{ reply: string; actionsTaken: AiActionLog[]; pendingConfirmations?: Array<{ id: string; tool: string; args: Record<string, unknown>; summary: string }>; snapshot: AiSnapshotSummary | null }>("/admin/ai/chat", { method: "POST", body: JSON.stringify({ messages }) }),
    aiConfirm: (tool: string, args: Record<string, unknown>) => request<{ result: unknown; actionsTaken: AiActionLog[]; snapshot: AiSnapshotSummary | null }>("/admin/ai/confirm", { method: "POST", body: JSON.stringify({ tool, args }) }),
    aiCreateSnapshot: (summary?: string) => request<{ snapshot: AiSnapshotSummary }>("/admin/ai/snapshot", { method: "POST", body: JSON.stringify({ summary }) }),
    aiRollback: (snapshotId: string) => request<{ ok: boolean; restoredSummary: string; snapshots: AiSnapshotSummary[] }>(`/admin/ai/rollback/${encodeURIComponent(snapshotId)}`, { method: "POST", body: "{}" }),
    growth: () => request<{ vipTiers: VipTiersConfig; flashSale: FlashSaleConfig; referral: ReferralConfig; referralStats: Record<string, { count: number; totalEarned: number }>; tickets: SupportTicketRecord[]; reviews: ReviewRecord[] }>("/admin/growth"),
    saveVipTiers: (cfg: VipTiersConfig) => request<{ vipTiers: VipTiersConfig }>("/admin/vip-tiers", { method: "PUT", body: JSON.stringify(cfg) }),
    saveFlashSale: (cfg: FlashSaleConfig) => request<{ flashSale: FlashSaleConfig }>("/admin/flash-sale", { method: "PUT", body: JSON.stringify(cfg) }),
    saveReferral: (cfg: ReferralConfig) => request<{ referral: ReferralConfig }>("/admin/referral", { method: "PUT", body: JSON.stringify(cfg) }),
    updateTicket: (id: string, body: { status: SupportTicketRecord["status"]; adminReply?: string; replacementCode?: string }) => request<{ tickets: SupportTicketRecord[] }>(`/admin/tickets/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(body) }),
    deleteReview: (id: string) => request<{ reviews: ReviewRecord[] }>(`/admin/reviews/${encodeURIComponent(id)}`, { method: "DELETE", body: "{}" }),
  },
};
