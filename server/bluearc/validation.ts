export const MEDIA_PRESETS = {
  product: { ratio: "1:1", width: 1000, height: 1000 },
  popup_announcement: { ratio: "1:1", width: 1000, height: 1000 },
  logo: { ratio: "1:1", width: 512, height: 512 },
  profile_avatar: { ratio: "1:1", width: 512, height: 512 },
  topup_instructions: { ratio: "1:1", width: 1000, height: 1000 },
  category_banner: { ratio: "164:45", width: 1640, height: 450 },
  hero_slider: { ratio: "4:1", width: 2000, height: 500 },
  announcement_list: { ratio: "16:9", width: 1280, height: 720 },
  desktop_background: { ratio: "16:9", width: 1920, height: 1080 },
  side_announcement: { ratio: "1:2", width: 500, height: 1000 },
  help_button: { ratio: "2:1", width: 1000, height: 500 },
  tablet_background: { ratio: "3:4", width: 1024, height: 1366 },
  mobile_background: { ratio: "9:16", width: 1080, height: 1920 },
} as const;

export type MediaPresetKey = keyof typeof MEDIA_PRESETS;

export function normalizeTrueMoneyPhone(value: unknown): string {
  if (typeof value !== "string") return "";
  const normalized = value.replace(/[\s-]/g, "");
  if (!normalized) return "";
  if (!/^(0\d{9}|\+66\d{9})$/.test(normalized)) throw new Error("INVALID_PHONE");
  return normalized;
}

export function validateGiftLink(value: unknown): string {
  if (typeof value !== "string" || value.length > 2048) throw new Error("INVALID_GIFT_LINK");
  let parsed: URL;
  try { parsed = new URL(value.trim()); } catch { throw new Error("INVALID_GIFT_LINK"); }
  if (parsed.protocol !== "https:" || parsed.hostname.toLowerCase() !== "gift.truemoney.com" || parsed.username || parsed.password) {
    throw new Error("INVALID_GIFT_LINK");
  }
  if (!parsed.pathname.startsWith("/campaign/") || !parsed.searchParams.get("v")) throw new Error("INVALID_GIFT_LINK");
  return parsed.toString();
}

export function sanitizeProviderMessage(value: unknown, secrets: string[] = []): string {
  let text = typeof value === "string" ? value : "ไม่สามารถยืนยันรายการได้";
  text = text.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  text = text.replace(/https:\/\/gift\.truemoney\.com\/campaign\/[^\s"'<>]*/gi, "[ซ่อนข้อมูล]");
  for (const secret of [...secrets].filter(Boolean).sort((left, right) => right.length - left.length)) {
    text = text.split(secret).join("[ซ่อนข้อมูล]");
  }
  return text.slice(0, 500) || "ไม่สามารถยืนยันรายการได้";
}

export function hasAtMostTwoDecimalPlaces(value: number): boolean {
  return Number.isFinite(value) && Math.round(value * 100) / 100 === value;
}

export function isValidMediaPreset(key: unknown): key is MediaPresetKey {
  return typeof key === "string" && Object.hasOwn(MEDIA_PRESETS, key);
}

export function validateMediaDimensions(preset: MediaPresetKey, width: number, height: number) {
  const target = MEDIA_PRESETS[preset];
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > 2500 || height > 2500) return false;
  const expected = target.width / target.height;
  return Math.abs(width / height - expected) <= 0.012;
}

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
