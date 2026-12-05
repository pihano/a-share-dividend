import { describe, expect, it } from "vitest";
import { AMOUNT_1W, LOT, lotPlan } from "./lot-plan";

describe("lotPlan", () => {
  it("1 万元按整手买入：股数、成本、剩余、年分红", () => {
    const plan = lotPlan(4.58, 0.272);
    expect(plan.priceUsable).toBe(true);
    expect(plan.lots).toBe(21);
    expect(plan.shares).toBe(21 * LOT);
    expect(plan.cost).toBeCloseTo(9618, 6);
    expect(plan.rest).toBeCloseTo(AMOUNT_1W - 9618, 6);
    expect(plan.annual).toBeCloseTo(2100 * 0.272, 6);
    expect(plan.minLot).toBeCloseTo(458, 6);
    expect(plan.cannotAfford).toBe(false);
  });

  it("买不起一手：股数与分红为 0，但给出最低一手金额", () => {
    const plan = lotPlan(1330, 0.5);
    expect(plan.priceUsable).toBe(true);
    expect(plan.lots).toBe(0);
    expect(plan.shares).toBe(0);
    expect(plan.cost).toBe(0);
    expect(plan.rest).toBe(AMOUNT_1W);
    expect(plan.annual).toBe(0);
    expect(plan.minLot).toBeCloseTo(133000, 6);
    expect(plan.cannotAfford).toBe(true);
  });

  it("现价缺失或非正数：不可测算", () => {
    for (const price of [null, undefined, 0, -1, Number.NaN]) {
      const plan = lotPlan(price, 0.3);
      expect(plan.priceUsable, String(price)).toBe(false);
      expect(plan.shares).toBe(0);
      expect(plan.annual).toBeNull();
      expect(plan.minLot).toBeNull();
      expect(plan.cannotAfford).toBe(false);
    }
  });

  it("缺 3 年均每股分红：股数照算，年分红为 null", () => {
    const plan = lotPlan(10, null);
    expect(plan.priceUsable).toBe(true);
    expect(plan.shares).toBe(1000);
    expect(plan.annual).toBeNull();
    expect(plan.cannotAfford).toBe(false);
  });

  it("自定义投入金额", () => {
    const plan = lotPlan(4.58, 0.272, 5000);
    expect(plan.lots).toBe(10);
    expect(plan.shares).toBe(1000);
    expect(plan.cost).toBeCloseTo(4580, 6);
    expect(plan.rest).toBeCloseTo(420, 6);
    expect(plan.annual).toBeCloseTo(272, 6);
  });

  it("金额为 0 或非法：买不起一手", () => {
    for (const amount of [0, -100, Number.NaN]) {
      const plan = lotPlan(10, 0.3, amount);
      expect(plan.priceUsable, String(amount)).toBe(true);
      expect(plan.lots).toBe(0);
      expect(plan.annual).toBe(0);
      expect(plan.cannotAfford).toBe(true);
    }
  });
});
