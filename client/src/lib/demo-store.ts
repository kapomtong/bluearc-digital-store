import type { Product } from "@/types/store";

export const defaultProducts: Product[] = [
  {
    id: 1,
    stock: 36,
    title: "Mobile Legends Diamonds",
    shortName: "MLBB",
    type: "86 Diamonds · เติมเข้า UID ทันที",
    category: "เติมเกม",
    price: 49,
    oldPrice: 59,
    tone: "mint",
    icon: "✦",
    badge: "ขายดีอันดับ 1",
    sold: "1.2k+",
    rating: "4.9",
    deliverySpeed: "เข้าไอดี ~15 วิ",
    description: "แพ็กเพชรยอดนิยมสำหรับสายไต่แรงก์ ใช้แค่ User ID และ Zone ID ไม่ต้องให้รหัสผ่าน ปลอดภัย 100%",
    highlights: ["เติมตรงเข้าเซิร์ฟเวอร์อัตโนมัติ", "ไม่ต้องใช้รหัสผ่านเกม", "รองรับทุกไอดีโซนไทยและโกลบอล"],
    requiresUid: true,
    uidLabel: "User ID",
    serverLabel: "Zone ID (4 หลัก)",
  },
  {
    id: 2,
    stock: 18,
    title: "Riot Points (Valorant / LoL)",
    shortName: "RIOT",
    type: "575 RP · โค้ด Global",
    category: "บัตรเติมเงิน",
    price: 189,
    tone: "coral",
    icon: "◈",
    badge: "ยอดนิยม",
    sold: "860+",
    rating: "4.9",
    deliverySpeed: "รับโค้ดทันที",
    description: "บัตรเติมเงิน Riot Pin แท้ ใช้แลก VP ใน Valorant หรือ RP ใน League of Legends ได้ทันทีหลังชำระเงิน",
    highlights: ["โค้ดแท้จากตัวแทนจำหน่ายโดยตรง", "รับรหัสหน้าเว็บทันทีไม่ต้องรอแอดมิน", "เก็บประวัติโค้ดไว้ดูย้อนหลังได้"],
    requiresUid: false,
  },
  {
    id: 3,
    stock: 12,
    title: "Free Fire Diamonds",
    shortName: "FF",
    type: "100 Diamonds · เข้าไว",
    category: "เติมเกม",
    price: 35,
    oldPrice: 39,
    tone: "amber",
    icon: "◆",
    badge: "ลดราคา",
    sold: "740+",
    rating: "4.8",
    deliverySpeed: "เข้าไอดี ~20 วิ",
    description: "เติมเพชร Free Fire ราคาประหยัด ใช้เพียงเลข UID ผู้เล่น กดสั่งแล้วรอรับเพชรในเกมได้เลย",
    highlights: ["ใช้แค่เลข UID ไม่ต้องล็อกอิน", "คิดเรทราคาคุ้มกว่าเติมในเกม", "รับประกันเพชรเข้าครบทุกเม็ด"],
    requiresUid: true,
    uidLabel: "Player UID",
  },
  {
    id: 4,
    stock: 8,
    title: "Steam Wallet Code",
    shortName: "STEAM",
    type: "฿100 · โซนไทย (THB)",
    category: "บัตรเติมเงิน",
    price: 100,
    tone: "blue",
    icon: "S",
    badge: "พร้อมส่ง",
    sold: "520+",
    rating: "5.0",
    deliverySpeed: "รับโค้ดทันที",
    description: "รหัสเติมเงิน Steam Wallet โซนประเทศไทย (THB) เติมเต็มจำนวน 100 บาท ไม่หักค่าธรรมเนียมเพิ่ม",
    highlights: ["รับโค้ดทันทีหลังกดสั่งซื้อ", "ใช้ซื้อเกมและไอเทมในตลาดชุมชนได้", "มีทีมงานช่วยเช็กหากโค้ดมีปัญหา"],
    requiresUid: false,
  },
  {
    id: 5,
    stock: 20,
    title: "Roblox Digital Credit",
    shortName: "ROBUX",
    type: "400 Robux · Gift Card",
    category: "โค้ดดิจิทัล",
    price: 149,
    tone: "lavender",
    icon: "⬡",
    sold: "390+",
    rating: "4.9",
    deliverySpeed: "รับโค้ดทันที",
    description: "บัตรของขวัญ Roblox สำหรับแลกเป็น Robux เข้าบัญชี ปลอดภัย ไม่เสี่ยงโดนแบน ใช้งานง่ายผ่านหน้า Redeem",
    highlights: ["โค้ด Global ใช้ได้ทุกบัญชี", "แถมไอเทมโบนัสประจำเดือนจาก Roblox", "ส่งโค้ดอัตโนมัติ 24 ชั่วโมง"],
    requiresUid: false,
  },
  {
    id: 6,
    stock: 10,
    title: "PUBG Mobile UC",
    shortName: "PUBG",
    type: "60 UC · Global ID",
    category: "เติมเกม",
    price: 39,
    tone: "sand",
    icon: "▣",
    sold: "310+",
    rating: "4.8",
    deliverySpeed: "เข้าไอดี ~25 วิ",
    description: "เติม UC เกม PUBG Mobile เวอร์ชัน Global ด้วย Character ID สะดวก รวดเร็ว ทันใจสายเปิดกล่อง",
    highlights: ["รองรับเฉพาะเซิร์ฟเวอร์ Global", "ตรวจสอบชื่อตัวละครให้อัตโนมัติ", "มีทีมงานคอยดูแลตลอด 24 ชม."],
    requiresUid: true,
    uidLabel: "Character ID",
  },
];

export const defaultCategories = ["เติมเกม", "บัตรเติมเงิน", "โค้ดดิจิทัล"];

export interface MiniGameSettings {
  wheelOdds: number[];
  coinWinPercent: number;
  chestCashPercent: number;
  chestSaltPercent: number;
  chestRetryPercent: number;
  chestPrizeMin: number;
  chestPrizeMax: number;
  rpsWinPercent: number;
  rpsDrawPercent: number;
  rpsLosePercent: number;
}

export interface DemoStoreState {
  products: Product[];
  categories: string[];
  miniGameSettings: MiniGameSettings;
}

export const defaultMiniGameSettings: MiniGameSettings = {
  wheelOdds: [15, 10, 15, 10, 5, 10, 15, 20],
  coinWinPercent: 50,
  chestCashPercent: 45,
  chestSaltPercent: 35,
  chestRetryPercent: 20,
  chestPrizeMin: 5,
  chestPrizeMax: 50,
  rpsWinPercent: 33,
  rpsDrawPercent: 34,
  rpsLosePercent: 33,
};

const STORAGE_KEY = "bluearc-demo-store-v1";

export function loadDemoStore(): DemoStoreState {
  if (typeof window === "undefined") {
    return { products: defaultProducts, categories: defaultCategories, miniGameSettings: defaultMiniGameSettings };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { products: defaultProducts, categories: defaultCategories, miniGameSettings: defaultMiniGameSettings };
    const parsed = JSON.parse(raw) as Partial<DemoStoreState>;
    const products = Array.isArray(parsed.products) ? parsed.products : defaultProducts;
    const categories = Array.isArray(parsed.categories) ? parsed.categories.filter((x): x is string => typeof x === "string") : defaultCategories;
    const saved = parsed.miniGameSettings as Partial<MiniGameSettings> | undefined;
    const wheelOdds = Array.isArray(saved?.wheelOdds) && saved.wheelOdds.length === 8
      ? saved.wheelOdds.map((n) => Number.isFinite(n) && n >= 0 ? n : 0)
      : defaultMiniGameSettings.wheelOdds;
    const settings: MiniGameSettings = {
      ...defaultMiniGameSettings,
      ...saved,
      wheelOdds,
    };
    for (const key of ["coinWinPercent", "chestCashPercent", "chestSaltPercent", "chestRetryPercent", "rpsWinPercent", "rpsDrawPercent", "rpsLosePercent"] as const) {
      const value = settings[key];
      if (!Number.isFinite(value) || value < 0 || value > 100) settings[key] = defaultMiniGameSettings[key];
    }
    if (!Number.isFinite(settings.chestPrizeMin) || settings.chestPrizeMin < 0) settings.chestPrizeMin = defaultMiniGameSettings.chestPrizeMin;
    if (!Number.isFinite(settings.chestPrizeMax) || settings.chestPrizeMax < settings.chestPrizeMin) settings.chestPrizeMax = Math.max(settings.chestPrizeMin, defaultMiniGameSettings.chestPrizeMax);
    return { products, categories, miniGameSettings: settings };
  } catch {
    return { products: defaultProducts, categories: defaultCategories, miniGameSettings: defaultMiniGameSettings };
  }
}

export function saveDemoStore(state: DemoStoreState) {
  if (typeof window !== "undefined") window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}
