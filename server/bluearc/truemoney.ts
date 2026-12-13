const TRUEMONEY_ENDPOINT = "https://www.planariashop.com/api/truewallet.php";

export interface TrueMoneyGiftPayload {
  keyapi: string;
  phone: string;
  gift_link: string;
}

export async function submitTrueMoneyGift(payload: TrueMoneyGiftPayload): Promise<globalThis.Response> {
  if (process.env.NODE_ENV === "test" || process.env.VITEST === "true") {
    throw new Error("TRUEMONEY_LIVE_PROVIDER_DISABLED_IN_TESTS");
  }
  return fetch(TRUEMONEY_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(20000),
  });
}
