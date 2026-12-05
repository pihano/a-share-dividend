"use client";

import { useMemo, useState } from "react";
import { LOT, lotPlan } from "@/lib/lot-plan";
import { money } from "@/lib/format";

type YearDps = { fy: number; dps: number };

type Props = {
  price: number | null;
  dpsAvg: number | null;
  years: YearDps[];
  /** 银行一年期定存利率 %（对比基准） */
  bankRate?: number;
};

export default function Calculator({ price, dpsAvg, years, bankRate = 0.95 }: Props) {
  const [amount, setAmount] = useState(10000);
  const plan = useMemo(() => lotPlan(price, dpsAvg, amount), [price, dpsAvg, amount]);

  if (!plan.priceUsable) {
    return (
      <div className="calc-empty" role="status">
        <h3>暂无现价，无法按整手测算</h3>
        <p>该股当前没有可用的行情价格，1 万元方案与股息率都无法计算；分红历史与财务数据仍可参考。</p>
      </div>
    );
  }

  if (plan.annual === null) {
    return (
      <div className="calc-empty" role="status">
        <h3>暂无 3 年分红数据</h3>
        <p>该股缺少最近 3 年的每股分红记录，无法估算一年能分多少。</p>
      </div>
    );
  }

  const minLot = plan.minLot ?? 0;
  const annual = plan.annual;

  // 1 万元买不起一手：给出最低一手的价格与分红，而不是静默显示 0
  if (plan.cannotAfford) {
    const oneLotAnnual = LOT * (dpsAvg ?? 0);
    return (
      <div>
        <div className="calc">
          <div className="field">
            <label htmlFor="amt">投入金额（元）</label>
            <input
              id="amt"
              type="number"
              step={1000}
              min={0}
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
              style={{ width: 150 }}
              inputMode="numeric"
            />
          </div>
          <button type="button" className="btn-quiet" onClick={() => setAmount(Math.ceil(minLot))}>
            按一手 {money(Math.ceil(minLot), 0)} 元测算
          </button>
        </div>

        <div className="calc-empty" role="status">
          <h3>按整手规则，{money(amount, 0)} 元买不起 1 手</h3>
          <p>
            现价 <b>{money(price)} 元</b>，一手（100 股）需要 <b>{money(minLot, 0)} 元</b>。
            A 股按整手成交，不足一手的资金不产生分红。
          </p>
          <p>
            若按最低一手买入 <b>{money(minLot, 0)} 元</b>，一年税前分红约 <b>{money(oneLotAnnual, 0)} 元</b>
            （3 年平均每股分红 {money(dpsAvg, 3)} 元 × 100 股）。
          </p>
        </div>

        <p className="calc-note">
          分红为税前、按最近 3 年均值估算（{years.map((y) => `${y.fy} 年 ${y.dps.toFixed(3)} 元`).join(" / ")}）。
          持股满 1 年免征红利税，1 个月至 1 年扣 10%，1 个月内扣 20%；除权日股价会等额下调。
        </p>
      </div>
    );
  }

  const amt = plan.cost + plan.rest;
  const bank = (amt * bankRate) / 100;
  const monthly = annual / 12;
  const yieldOnCost = plan.cost > 0 ? (annual / plan.cost) * 100 : 0;
  const multiple = bank > 0 ? annual / bank : 0;

  return (
    <div>
      <div className="calc">
        <div className="field">
          <label htmlFor="amt">投入金额（元）</label>
          <input
            id="amt"
            type="number"
            step={1000}
            min={0}
            value={amount}
            onChange={(e) => setAmount(Number(e.target.value))}
            style={{ width: 150 }}
            inputMode="numeric"
            aria-describedby="calc-rule"
          />
        </div>
        <div className="field">
          <span className="field-label">现价 / 3 年均每股分红</span>
          <span className="calc-static">
            {money(price)} 元 / {money(dpsAvg, 3)} 元
          </span>
        </div>
      </div>

      <div className="calc-out">
        <div>
          <b className="tone-high">{money(annual, 0)} 元</b>
          <span>一年税前分红 · 平均每月 {money(monthly, 1)} 元</span>
        </div>
        <div>
          <b>{plan.shares.toLocaleString("zh-CN")} 股</b>
          <span>
            {plan.lots} 手 · 实际花费 {money(plan.cost, 0)} 元
          </span>
        </div>
        <div>
          <b>{money(yieldOnCost)}%</b>
          <span>按实际成交价算的股息率</span>
        </div>
        <div>
          <b className="tone-low">{money(bank, 0)} 元</b>
          <span>同样金额存银行一年（{bankRate}%）</span>
        </div>
        <div>
          <b className={multiple >= 3 ? "tone-high" : "tone-low"}>
            {multiple ? `${money(multiple, 1)} 倍` : "—"}
          </b>
          <span>分红 ÷ 银行利息</span>
        </div>
        <div>
          <b className="tone-low">{money(plan.rest, 0)} 元</b>
          <span>剩余现金 · 不足一手不产生分红</span>
        </div>
      </div>

      <p className="calc-note" id="calc-rule">
        A 股按整手（100 股）成交：{money(amt, 0)} 元只能买 {plan.lots} 手，剩 {money(plan.rest, 0)} 元买不起一手。
        分红为税前、按最近 3 年均值估算（{years.map((y) => `${y.fy} 年 ${y.dps.toFixed(3)} 元`).join(" / ")}）；
        该股最近 3 年有未分红年份时均值会被拉低，属保守估计。持股满 1 年免征红利税，1 个月至 1 年扣 10%，
        1 个月内扣 20%；除权日股价会等额下调。
      </p>
    </div>
  );
}
