import type { StoreCatalog } from "@/lib/bluearc-api";

export interface StoreContactConfig {
  line: string;
  discord: string;
  facebook: string;
  email: string;
  note: string;
}

export interface QuickTileConfig {
  id: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  action: "catalog" | "wallet" | "orders" | "minigame" | "support" | "url";
  customUrl?: string;
}

export interface StoreThemeConfig {
  brandName: string;
  logoUrl: string;
  toplineText: string;
  marqueeText?: string;
  particleMode?: "none" | "sparkles" | "gaming" | "snow";
  showRecentPurchases?: boolean;
  heroEyebrow: string;
  heroTitle: string;
  heroSubtitle: string;
  heroBannerUrl: string;
  desktopBgUrl?: string;
  tabletBgUrl?: string;
  mobileBgUrl?: string;
  sideBannerUrl?: string;
  helpBannerUrl?: string;
  popupBannerUrl?: string;
  popupSlides?: string[];
  quickTiles?: QuickTileConfig[];
  primaryColor: string;
  accentColor: string;
  textColor?: string;
  mutedTextColor?: string;
  surfaceMode: "light" | "dark";
  footerText: string;
}

export interface AdminMiniGamePrize {
  id: string;
  label: string;
  chance: number;
  rewardNote: string;
  imageUrl?: string;
}

export interface AdminMiniGame {
  id: string;
  title: string;
  description: string;
  price: number;
  badge: string;
  enabled: boolean;
  prizes: AdminMiniGamePrize[];
}

export interface AdminMiniGamesConfig {
  enabled: boolean;
  categoryName: string;
  games: AdminMiniGame[];
}


export interface StoreMenuItemConfig {
  id: string;
  label: string;
  visible: boolean;
  customUrl?: string;
}

export const defaultStoreMenus: StoreMenuItemConfig[] = [
  { id: "home", label: "หน้าหลัก", visible: true },
  { id: "catalog", label: "หมวดหมู่สินค้า", visible: true },
  { id: "minigame", label: "มินิเกม", visible: true },
  { id: "wallet", label: "กระเป๋าเงิน", visible: true },
  { id: "orders", label: "ประวัติสั่งซื้อ", visible: true },
  { id: "support", label: "ติดต่อผู้ดูแล", visible: true },
];

const CATALOG_CACHE_KEY = "bluearc_catalog_cache_v1";

export const defaultQuickTiles: QuickTileConfig[] = [
  { id: "tile-1", title: "เติมเงินอัตโนมัติ", subtitle: "TrueMoney Gift เข้าไว", imageUrl: "", action: "wallet" },
  { id: "tile-2", title: "เช็กออเดอร์ของฉัน", subtitle: "ดูโค้ดที่ได้รับทันที", imageUrl: "", action: "orders" },
  { id: "tile-3", title: "มินิเกมรางเลื่อน", subtitle: "ลุ้นรางวัลใหญ่สุดคุ้ม", imageUrl: "", action: "minigame" },
  { id: "tile-4", title: "ติดต่อแอดมิน", subtitle: "พร้อมช่วยดูแลตลอด 24 ชม.", imageUrl: "", action: "support" },
];

export const defaultThemeConfig: StoreThemeConfig = {
  brandName: "BlueArc",
  logoUrl: "",
  toplineText: "ร้านค้าดิจิทัลพร้อมส่ง · เช็กสถานะออเดอร์ได้ตลอด 24 ชม.",
  marqueeText: "บริการขายสินค้าดิจิทัลอัตโนมัติ 24 ชม. · เติมเงิน TrueMoney Gift เข้าทันที · มีแอดมินคอยดูแลตลอด",
  particleMode: "sparkles",
  showRecentPurchases: true,
  heroEyebrow: "BLUEARC DIGITAL STORE",
  heroTitle: "ยินดีต้อนรับสู่ร้าน\nBlueArc Store",
  heroSubtitle: "เลือกช้อปสินค้าดิจิทัลได้ง่ายๆ เติมเงินเข้ากระเป๋าแล้วกดสั่งซื้อ รอรับสินค้าได้เลย",
  heroBannerUrl: "",
  desktopBgUrl: "",
  tabletBgUrl: "",
  mobileBgUrl: "",
  sideBannerUrl: "",
  helpBannerUrl: "",
  popupBannerUrl: "",
  popupSlides: [],
  quickTiles: defaultQuickTiles,
  primaryColor: "#0b5ca8",
  accentColor: "#168ce0",
  textColor: "#0f172a",
  mutedTextColor: "#475569",
  surfaceMode: "light",
  footerText: "BlueArc Digital Store · ร้านค้าดิจิทัลพร้อมบริการตลอด 24 ชม.",
};

export function readCachedCatalog(): StoreCatalog | null {
  try {
    const raw = window.localStorage.getItem(CATALOG_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoreCatalog;
    if (!parsed || !Array.isArray(parsed.categories) || !Array.isArray(parsed.products)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeCachedCatalog(catalog: StoreCatalog) {
  try {
    window.localStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify(catalog));
  } catch {
    undefined;
  }
}

export function parseStoreContact(media: Record<string, unknown> | undefined): StoreContactConfig {
  const raw = media?.__storeContact;
  const obj = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
  return {
    line: typeof obj.line === "string" ? obj.line : "",
    discord: typeof obj.discord === "string" ? obj.discord : "",
    facebook: typeof obj.facebook === "string" ? obj.facebook : "",
    email: typeof obj.email === "string" ? obj.email : "",
    note: typeof obj.note === "string" ? obj.note : "",
  };
}

export function parseStoreTheme(media: Record<string, unknown> | undefined): StoreThemeConfig {
  const raw = media?.__theme;
  const obj = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
  const str = (key: keyof StoreThemeConfig, fallback: string) =>
    typeof obj[key] === "string" && (obj[key] as string).trim() ? (obj[key] as string) : fallback;
  const color = (val: string, fallback: string) => (/^#[0-9a-fA-F]{6}$/.test(val.trim()) ? val.trim() : fallback);

  const particleMode = obj.particleMode === "none" || obj.particleMode === "gaming" || obj.particleMode === "snow" || obj.particleMode === "sparkles"
    ? obj.particleMode
    : "sparkles";
  const popupSlides = Array.isArray(obj.popupSlides)
    ? obj.popupSlides.filter((x): x is string => typeof x === "string" && x.trim().length > 0)
    : [];
  const quickTiles = Array.isArray(obj.quickTiles) && obj.quickTiles.length > 0
    ? obj.quickTiles
        .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === "object"))
        .slice(0, 4)
        .map((x, idx) => ({
          id: typeof x.id === "string" ? x.id : `tile-${idx + 1}`,
          title: typeof x.title === "string" ? x.title : defaultQuickTiles[idx]?.title || `เมนู ${idx + 1}`,
          subtitle: typeof x.subtitle === "string" ? x.subtitle : defaultQuickTiles[idx]?.subtitle || "",
          imageUrl: typeof x.imageUrl === "string" ? x.imageUrl : "",
          action: (["catalog", "wallet", "orders", "minigame", "support", "url"].includes(String(x.action)) ? String(x.action) : "catalog") as QuickTileConfig["action"],
          customUrl: typeof x.customUrl === "string" ? x.customUrl : "",
        }))
    : defaultQuickTiles;

  return {
    brandName: str("brandName", defaultThemeConfig.brandName),
    logoUrl: typeof obj.logoUrl === "string" ? obj.logoUrl : (typeof media?.logo === "string" ? media.logo : ""),
    toplineText: str("toplineText", defaultThemeConfig.toplineText),
    marqueeText: str("marqueeText", defaultThemeConfig.marqueeText || defaultThemeConfig.toplineText),
    particleMode,
    showRecentPurchases: obj.showRecentPurchases !== false,
    heroEyebrow: str("heroEyebrow", defaultThemeConfig.heroEyebrow),
    heroTitle: str("heroTitle", defaultThemeConfig.heroTitle),
    heroSubtitle: str("heroSubtitle", defaultThemeConfig.heroSubtitle),
    heroBannerUrl: typeof obj.heroBannerUrl === "string" ? obj.heroBannerUrl : (typeof media?.hero_slider === "string" ? media.hero_slider : ""),
    desktopBgUrl: typeof obj.desktopBgUrl === "string" ? obj.desktopBgUrl : "",
    tabletBgUrl: typeof obj.tabletBgUrl === "string" ? obj.tabletBgUrl : "",
    mobileBgUrl: typeof obj.mobileBgUrl === "string" ? obj.mobileBgUrl : "",
    sideBannerUrl: typeof obj.sideBannerUrl === "string" ? obj.sideBannerUrl : "",
    helpBannerUrl: typeof obj.helpBannerUrl === "string" ? obj.helpBannerUrl : "",
    popupBannerUrl: typeof obj.popupBannerUrl === "string" ? obj.popupBannerUrl : "",
    popupSlides,
    quickTiles,
    primaryColor: color(str("primaryColor", defaultThemeConfig.primaryColor), defaultThemeConfig.primaryColor),
    accentColor: color(str("accentColor", defaultThemeConfig.accentColor), defaultThemeConfig.accentColor),
    textColor: typeof obj.textColor === "string" && /^#[0-9a-fA-F]{6}$/.test(obj.textColor.trim()) ? obj.textColor.trim() : (obj.surfaceMode === "dark" ? "#f8fafc" : "#0f172a"),
    mutedTextColor: typeof obj.mutedTextColor === "string" && /^#[0-9a-fA-F]{6}$/.test(obj.mutedTextColor.trim()) ? obj.mutedTextColor.trim() : (obj.surfaceMode === "dark" ? "#cbd5e1" : "#475569"),
    surfaceMode: obj.surfaceMode === "dark" ? "dark" : "light",
    footerText: str("footerText", defaultThemeConfig.footerText),
  };
}

export function parseMiniGamesConfig(media: Record<string, unknown> | undefined): AdminMiniGamesConfig {
  const raw = media?.__miniGames;
  const obj = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
  const gamesRaw = Array.isArray(obj.games) ? obj.games : [];
  const games: AdminMiniGame[] = gamesRaw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .map((item, idx) => {
      const prizesRaw = Array.isArray(item.prizes) ? item.prizes : [];
      const prizes: AdminMiniGamePrize[] = prizesRaw
        .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === "object"))
        .map((p, pIdx) => ({
          id: typeof p.id === "string" && p.id ? p.id : `prize-${idx}-${pIdx}`,
          label: typeof p.label === "string" ? p.label : "รางวัลพิเศษ",
          chance: Number.isFinite(Number(p.chance)) ? Math.max(0, Number(p.chance)) : 0,
          rewardNote: typeof p.rewardNote === "string" ? p.rewardNote : "",
          imageUrl: typeof p.imageUrl === "string" ? p.imageUrl : "",
        }));
      return {
        id: typeof item.id === "string" && item.id ? item.id : `game-${idx}`,
        title: typeof item.title === "string" ? item.title : "กล่องสุ่มรางวัล",
        description: typeof item.description === "string" ? item.description : "",
        price: Number.isFinite(Number(item.price)) ? Math.max(0, Number(item.price)) : 0,
        badge: typeof item.badge === "string" ? item.badge : "สุ่มรางวัล",
        enabled: item.enabled !== false,
        prizes,
      };
    });
  return {
    enabled: obj.enabled === true,
    categoryName: typeof obj.categoryName === "string" && obj.categoryName.trim() ? obj.categoryName.trim() : "มินิเกม & กล่องสุ่ม",
    games,
  };
}

export function parseStoreMenus(media: Record<string, unknown> | undefined): StoreMenuItemConfig[] {
  const raw = media?.__menus;
  if (!Array.isArray(raw) || raw.length === 0) return defaultStoreMenus.map((m) => ({ ...m }));
  const parsed: StoreMenuItemConfig[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === "string" ? obj.id.trim() : "";
    const label = typeof obj.label === "string" ? obj.label.trim() : "";
    if (!id || !label) continue;
    parsed.push({
      id,
      label,
      visible: obj.visible !== false,
      customUrl: typeof obj.customUrl === "string" ? obj.customUrl.trim() : "",
    });
  }
  if (parsed.length === 0) return defaultStoreMenus.map((m) => ({ ...m }));
  for (const def of defaultStoreMenus) {
    if (!parsed.some((p) => p.id === def.id)) parsed.push({ ...def });
  }
  return parsed;
}
