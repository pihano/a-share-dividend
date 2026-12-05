/** A 股最小成交单位：1 手 = 100 股 */
export const LOT = 100;

/** 「1 万元方案」的默认投入金额 */
export const AMOUNT_1W = 10000;

export type LotPlan = {
  /** 现价可用（有限且 > 0）；false 时其余数字无意义 */
  priceUsable: boolean;
  lots: number;
  shares: number;
  cost: number;
  rest: number;
  /** 一年税前分红；缺 3 年均每股分红时为 null */
  annual: number | null;
  /** 买一手需要的钱；现价不可用时为 null */
  minLot: number | null;
  /** 投入金额不足一手 */
  cannotAfford: boolean;
};

function isUsablePrice(price: number | null | undefined): price is number {
  return typeof price === "number" && Number.isFinite(price) && price > 0;
}

/**
 * 给定现价、3 年均每股分红与投入金额，算出整手方案。
 * 不取整、不格式化：展示层用 format.ts 处理位数与缺失值。
 */
export function lotPlan(
  price: number | null | undefined,
  dpsAvg: number | null | undefined,
  amount: number = AMOUNT_1W,
): LotPlan {
  const amt = Number.isFinite(amount) && amount > 0 ? amount : 0;

  if (!isUsablePrice(price)) {
    return {
      priceUsable: false,
      lots: 0,
      shares: 0,
      cost: 0,
      rest: amt,
      annual: null,
      minLot: null,
      cannotAfford: false,
    };
  }

  const lots = Math.floor(amt / (price * LOT));
  const shares = lots * LOT;
  const cost = shares * price;
  const annual = typeof dpsAvg === "number" && Number.isFinite(dpsAvg) ? shares * dpsAvg : null;

  return {
    priceUsable: true,
    lots,
    shares,
    cost,
    rest: amt - cost,
    annual,
    minLot: price * LOT,
    cannotAfford: lots === 0,
  };
}
