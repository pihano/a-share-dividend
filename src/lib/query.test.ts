import Database from "better-sqlite3";
import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { lotPlan } from "./lot-plan";
import { SORT_SQL } from "./query";

const dbPath = path.join(process.cwd(), "data", "stocks.db");
const whenDb = existsSync(dbPath) ? describe : describe.skip;

type AnnualRow = { code: string; price: number; dps_avg3: number; sql_annual: number };

whenDb("SORT_SQL.annual", () => {
  it("与 lotPlan 对全表给出相同的年分红", () => {
    const db = new Database(dbPath, { readonly: true, fileMustExist: true });
    try {
      const rows = db
        .prepare(
          `SELECT s.code, s.price, m.dps_avg3, ${SORT_SQL.annual} AS sql_annual
           FROM stocks s JOIN metrics m ON m.code = s.code
           WHERE s.price > 0 AND m.dps_avg3 IS NOT NULL`,
        )
        .all() as AnnualRow[];

      expect(rows.length).toBeGreaterThan(0);
      for (const row of rows) {
        const plan = lotPlan(row.price, row.dps_avg3);
        expect(plan.annual, row.code).not.toBeNull();
        expect(plan.annual, row.code).toBeCloseTo(row.sql_annual, 6);
      }
    } finally {
      db.close();
    }
  });
});
