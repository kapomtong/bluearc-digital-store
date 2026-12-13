import { describe, expect, it } from "vitest";
import {
  isUuid,
  isValidMediaPreset,
  hasAtMostTwoDecimalPlaces,
  MEDIA_PRESETS,
  normalizeTrueMoneyPhone,
  sanitizeProviderMessage,
  validateGiftLink,
  validateMediaDimensions,
} from "./validation";

describe("BlueArc input validation", () => {
  it("accepts only secure TrueMoney gift campaign URLs", () => {
    expect(validateGiftLink("https://gift.truemoney.com/campaign/?v=abc123")).toContain("gift.truemoney.com");
    for (const value of ["http://gift.truemoney.com/campaign/?v=x", "https://evil.example/campaign/?v=x", "https://gift.truemoney.com/other?v=x", "https://gift.truemoney.com/campaign/"]) {
      expect(() => validateGiftLink(value)).toThrow("INVALID_GIFT_LINK");
    }
  });

  it("normalizes supported Thai account phone formats", () => {
    expect(normalizeTrueMoneyPhone("081-234-5678")).toBe("0812345678");
    expect(normalizeTrueMoneyPhone("+66812345678")).toBe("+66812345678");
    expect(() => normalizeTrueMoneyPhone("123")).toThrow("INVALID_PHONE");
  });

  it("scrubs provider echoes of secret values and private phone settings", () => {
    expect(sanitizeProviderMessage("bad key 123 phone 0812345678 link abc", ["123", "0812345678", "abc"]))
      .toBe("bad key [ซ่อนข้อมูล] phone [ซ่อนข้อมูล] link [ซ่อนข้อมูล]");
    expect(sanitizeProviderMessage("ตรวจสอบ https://gift.truemoney.com/campaign/?v=private-token"))
      .toBe("ตรวจสอบ [ซ่อนข้อมูล]");
  });

  it("rejects provider amounts that cannot be represented to two decimal places", () => {
    expect(hasAtMostTwoDecimalPlaces(12)).toBe(true);
    expect(hasAtMostTwoDecimalPlaces(12.3)).toBe(true);
    expect(hasAtMostTwoDecimalPlaces(0.29)).toBe(true);
    expect(hasAtMostTwoDecimalPlaces(12.345)).toBe(false);
    expect(hasAtMostTwoDecimalPlaces(Number.NaN)).toBe(false);
  });

  it("accepts only declared image presets and matching dimensions", () => {
    expect(isValidMediaPreset("category_banner")).toBe(true);
    expect(isValidMediaPreset("unknown")).toBe(false);
    for (const preset of Object.keys(MEDIA_PRESETS) as (keyof typeof MEDIA_PRESETS)[]) {
      const { width, height } = MEDIA_PRESETS[preset];
      expect(validateMediaDimensions(preset, width, height)).toBe(true);
    }
    expect(validateMediaDimensions("category_banner", 1000, 1000)).toBe(false);
  });

  it("validates UUID request keys", () => {
    expect(isUuid("550e8400-e29b-41d4-a716-446655440000")).toBe(true);
    expect(isUuid("not-a-uuid")).toBe(false);
  });
});
