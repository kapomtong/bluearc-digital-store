import type { MiniGameSettings } from "./arcade-settings";

export type ChestOutcome =
  | { kind: "cash"; amount: number }
  | { kind: "salt" }
  | { kind: "retry" };

export function pickWeightedIndex(weights: readonly number[], random = Math.random): number {
  const safeWeights = weights.map((weight) => Number.isFinite(weight) && weight > 0 ? weight : 0);
  const total = safeWeights.reduce((sum, weight) => sum + weight, 0);
  if (safeWeights.length === 0 || total <= 0) return 0;

  const threshold = Math.min(Math.max(random(), 0), 1 - Number.EPSILON) * total;
  let cumulative = 0;
  for (let index = 0; index < safeWeights.length; index += 1) {
    cumulative += safeWeights[index];
    if (threshold < cumulative) return index;
  }
  for (let index = safeWeights.length - 1; index >= 0; index -= 1) {
    if (safeWeights[index] > 0) return index;
  }
  return 0;
}

export function rollCoinResult(winPercent: number, random = Math.random): boolean {
  return random() * 100 < Math.min(100, Math.max(0, winPercent));
}

export function rollRpsResult(
  settings: Pick<MiniGameSettings, "rpsWinPercent" | "rpsDrawPercent" | "rpsLosePercent">,
  random = Math.random
): "win" | "draw" | "lose" {
  const index = pickWeightedIndex(
    [settings.rpsWinPercent, settings.rpsDrawPercent, settings.rpsLosePercent],
    random
  );
  return index === 0 ? "win" : index === 1 ? "draw" : "lose";
}

export function createChestBoard(settings: MiniGameSettings, random = Math.random): ChestOutcome[] {
  return Array.from({ length: 9 }, () => {
    const outcome = pickWeightedIndex(
      [settings.chestCashPercent, settings.chestSaltPercent, settings.chestRetryPercent],
      random
    );
    if (outcome === 1) return { kind: "salt" };
    if (outcome === 2) return { kind: "retry" };
    const min = Math.min(settings.chestPrizeMin, settings.chestPrizeMax);
    const max = Math.max(settings.chestPrizeMin, settings.chestPrizeMax);
    return { kind: "cash", amount: min + Math.floor(random() * (max - min + 1)) };
  });
}

export function cashOutChest(accumulated: number, outcome: ChestOutcome) {
  if (outcome.kind === "salt") return 0;
  if (outcome.kind === "cash") return accumulated + outcome.amount;
  return accumulated;
}
