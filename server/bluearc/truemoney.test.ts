import { afterEach, describe, expect, it, vi } from "vitest";
import { submitTrueMoneyGift } from "./truemoney";

afterEach(() => vi.unstubAllGlobals());

describe("TrueMoney provider guard", () => {
  it("fails closed in test mode before network access", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(submitTrueMoneyGift({ keyapi: "not-a-real-key", phone: "0812345678", gift_link: "https://gift.truemoney.com/campaign/?v=test" }))
      .rejects.toThrow("TRUEMONEY_LIVE_PROVIDER_DISABLED_IN_TESTS");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
