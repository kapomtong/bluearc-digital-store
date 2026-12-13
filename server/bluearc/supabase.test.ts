import { afterEach, describe, expect, it, vi } from "vitest";
import { getSupabaseUrl, isBlueArcAdmin, requireAdmin, type SupabaseUser } from "./supabase";

afterEach(() => vi.unstubAllEnvs());

describe("BlueArc Supabase endpoint", () => {
  it("uses the confirmed project URL when no override is set", () => {
    vi.stubEnv("SUPABASE_URL", "");
    expect(getSupabaseUrl()).toBe("https://uoqlgwdkuqfkkgaqfqqy.supabase.co");
  });

  it("rejects a URL for another project", () => {
    vi.stubEnv("SUPABASE_URL", "https://other-project.supabase.co");
    expect(() => getSupabaseUrl()).toThrow("Supabase URL ไม่ตรงกับโปรเจกต์ BlueArc ที่กำหนด");
  });
});

describe("BlueArc admin authorization", () => {
  const admin: SupabaseUser = {
    id: "9a5e19a8-8fa7-4d18-a2bd-9ececc68cf52",
    email: "owner@example.com",
    email_confirmed_at: "2026-12-13T00:00:00.000Z",
  };

  it("allows only the verified email configured in the server allowlist", () => {
    vi.stubEnv("BLUEARC_ADMIN_EMAIL", "owner@example.com");
    expect(isBlueArcAdmin(admin)).toBe(true);
    expect(isBlueArcAdmin({ ...admin, email: "someone@example.com" })).toBe(false);
  });

  it("does not grant Admin to an unverified account that matches the allowlist", () => {
    vi.stubEnv("BLUEARC_ADMIN_EMAIL", "owner@example.com");
    const unverified = { ...admin, email_confirmed_at: null, confirmed_at: null };
    expect(isBlueArcAdmin(unverified)).toBe(false);
    let error: unknown;
    try { requireAdmin(unverified); } catch (caught) { error = caught; }
    expect(error).toMatchObject({ status: 403 });
  });

  it("recognizes Supabase confirmed_at for verified accounts", () => {
    vi.stubEnv("BLUEARC_ADMIN_EMAIL", "owner@example.com");
    const verified = { ...admin, email_confirmed_at: null, confirmed_at: "2026-12-13T00:00:00.000Z" };
    expect(isBlueArcAdmin(verified)).toBe(true);
  });
});
