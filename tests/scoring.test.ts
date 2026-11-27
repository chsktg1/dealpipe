import { describe, it, expect, beforeAll } from "vitest";
import path from "node:path";
import { DealStore } from "../src/server/store.js";
import { RuleBasedExtractor } from "../src/extraction/ruleBasedExtractor.js";
import { scoreDeals } from "../src/scoring/scoreDeals.js";
import type { ExtractedDeal } from "../src/types.js";

let deals: ExtractedDeal[] = [];

beforeAll(async () => {
  const store = await DealStore.load(
    path.resolve(process.cwd(), "samples"),
    new RuleBasedExtractor(),
  );
  deals = store.list();
});

describe("scoring", () => {
  it("is deterministic: identical criteria produce identical rankings twice", () => {
    const criteria = { minCapRatePct: 5.5, targetMarkets: ["TX"], assetTypes: ["Multifamily"] };
    const first = scoreDeals(deals, criteria);
    const second = scoreDeals(deals, criteria);
    expect(second).toEqual(first);
    expect(first.map((r) => r.deal.id)).toEqual(second.map((r) => r.deal.id));
  });

  it("gates out deals below the minimum cap rate", () => {
    const results = scoreDeals(deals, { minCapRatePct: 6.0 });
    const byId = new Map(results.map((r) => [r.deal.id, r]));
    expect(byId.get("maple-court-apartments")!.eligible).toBe(false);
    expect(byId.get("desert-rose-retail")!.eligible).toBe(false);
    expect(byId.get("harbor-point-logistics")!.eligible).toBe(true);
    expect(byId.get("whitfield-office-tower")!.eligible).toBe(true);
    expect(byId.get("blue-mesa-hotel")!.eligible).toBe(true);
    for (const r of results.filter((r) => !r.eligible)) {
      expect(r.score).toBe(0);
      expect(r.reasons.length).toBeGreaterThan(0);
    }
  });

  it("gates out deals above the maximum price", () => {
    const results = scoreDeals(deals, { maxPrice: 20_000_000 });
    const eligibleIds = results.filter((r) => r.eligible).map((r) => r.deal.id);
    expect(eligibleIds.sort()).toEqual(
      ["desert-rose-retail", "maple-court-apartments"].sort(),
    );
  });

  it("rewards a target market match over an otherwise identical miss", () => {
    const results = scoreDeals(deals, { targetMarkets: ["Austin, TX"] });
    const maple = results.find((r) => r.deal.id === "maple-court-apartments")!;
    const desert = results.find((r) => r.deal.id === "desert-rose-retail")!;
    expect(maple.breakdown.market).toBe(20);
    expect(desert.breakdown.market).toBe(0);
  });

  it("matches a target market by state code alone", () => {
    const results = scoreDeals(deals, { targetMarkets: ["GA"] });
    const harbor = results.find((r) => r.deal.id === "harbor-point-logistics")!;
    expect(harbor.breakdown.market).toBe(20);
  });

  it("gives the neutral 10 points when no targets are set", () => {
    const results = scoreDeals(deals, {});
    for (const r of results) {
      expect(r.breakdown.market).toBe(10);
      expect(r.breakdown.assetType).toBe(10);
    }
  });

  it("computes the cap rate component on the documented 3 to 8 percent scale", () => {
    const results = scoreDeals(deals, {});
    const blueMesa = results.find((r) => r.deal.id === "blue-mesa-hotel")!;
    // (7.3 - 3) / (8 - 3) * 40 = 34.4
    expect(blueMesa.breakdown.capRate).toBeCloseTo(34.4, 5);
    const desert = results.find((r) => r.deal.id === "desert-rose-retail")!;
    // (5.2 - 3) / (8 - 3) * 40 = 17.6
    expect(desert.breakdown.capRate).toBeCloseTo(17.6, 5);
  });

  it("sums the breakdown into the total score", () => {
    const results = scoreDeals(deals, { targetMarkets: ["CO"], assetTypes: ["Hospitality"] });
    for (const r of results.filter((r) => r.eligible)) {
      const sum =
        r.breakdown.capRate + r.breakdown.price + r.breakdown.market + r.breakdown.assetType;
      expect(r.score).toBeCloseTo(sum, 5);
    }
  });

  it("ranks eligible deals by score, highest first", () => {
    const results = scoreDeals(deals, {});
    const eligibleScores = results.filter((r) => r.eligible).map((r) => r.score);
    const sorted = [...eligibleScores].sort((a, b) => b - a);
    expect(eligibleScores).toEqual(sorted);
    // With no criteria, the 7.3% cap hotel should lead on cap rate points.
    expect(results[0].deal.id).toBe("blue-mesa-hotel");
  });
});
