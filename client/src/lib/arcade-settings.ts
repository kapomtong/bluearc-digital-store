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

/** Fixed local-only entertainment settings; never used for Wallet or rewards. */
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
