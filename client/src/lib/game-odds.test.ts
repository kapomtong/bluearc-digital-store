import { describe, expect, it } from "vitest";
import { cashOutChest, createChestBoard, pickWeightedIndex, rollCoinResult, rollRpsResult } from "./game-odds";
import { defaultMiniGameSettings } from "./arcade-settings";

describe("configurable mini-game odds", () => {
  it("selects only outcomes with positive weight and respects weighted boundaries", () => {
    expect(pickWeightedIndex([0, 25, 75], () => 0)).toBe(1);
    expect(pickWeightedIndex([0, 25, 75], () => 0.249)).toBe(1);
    expect(pickWeightedIndex([0, 25, 75], () => 0.25)).toBe(2);
    expect(pickWeightedIndex([0, 0], () => 0.5)).toBe(0);
  });

  it("uses the configured coin win percent", () => {
    expect(rollCoinResult(30, () => 0.29)).toBe(true);
    expect(rollCoinResult(30, () => 0.3)).toBe(false);
  });

  it("respects configured win, draw, and lose boundaries for rock-paper-scissors", () => {
    const settings = { rpsWinPercent: 30, rpsDrawPercent: 20, rpsLosePercent: 50 };
    expect(rollRpsResult(settings, () => 0.29)).toBe("win");
    expect(rollRpsResult(settings, () => 0.3)).toBe("draw");
    expect(rollRpsResult(settings, () => 0.5)).toBe("lose");
  });

  it("builds exactly nine chest outcomes using the configured distribution", () => {
    const board = createChestBoard({
      ...defaultMiniGameSettings,
      chestCashPercent: 100,
      chestSaltPercent: 0,
      chestRetryPercent: 0,
      chestPrizeMin: 10,
      chestPrizeMax: 10,
    }, () => 0);
    expect(board).toHaveLength(9);
    expect(board.every((outcome) => outcome.kind === "cash" && outcome.amount === 10)).toBe(true);
  });

  it("keeps cash and retry outcomes but loses the whole pending amount on salt", () => {
    expect(cashOutChest(20, { kind: "cash", amount: 15 })).toBe(35);
    expect(cashOutChest(35, { kind: "retry" })).toBe(35);
    expect(cashOutChest(35, { kind: "salt" })).toBe(0);
  });
});
