import { describe, it, expect, beforeAll } from "vitest";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { RuleBasedExtractor } from "../src/extraction/ruleBasedExtractor.js";
import type { ExtractedDeal } from "../src/types.js";

const samplesDir = path.resolve(process.cwd(), "samples");
const extractor = new RuleBasedExtractor();

const expected: Record<
  string,
  Pick<
    ExtractedDeal,
    "name" | "assetType" | "city" | "state" | "price" | "capRatePct" | "noi"
  >
> = {
  "maple-court-apartments": {
    name: "Maple Court Apartments",
    assetType: "Multifamily",
    city: "Austin",
    state: "TX",
    price: 18_400_000,
    capRatePct: 5.6,
    noi: 1_030_400,
  },
  "harbor-point-logistics": {
    name: "Harbor Point Logistics Center",
    assetType: "Industrial",
    city: "Savannah",
    state: "GA",
    price: 32_750_000,
    capRatePct: 6.1,
    noi: 1_997_750,
  },
  "whitfield-office-tower": {
    name: "The Whitfield Office Tower",
    assetType: "Office",
    city: "Charlotte",
    state: "NC",
    price: 47_900_000,
    capRatePct: 6.8,
    noi: 3_257_200,
  },
  "desert-rose-retail": {
    name: "Desert Rose Retail Plaza",
    assetType: "Retail",
    city: "Phoenix",
    state: "AZ",
    price: 12_300_000,
    capRatePct: 5.2,
    noi: 639_600,
  },
  "blue-mesa-hotel": {
    name: "Blue Mesa Hotel",
    assetType: "Hospitality",
    city: "Denver",
    state: "CO",
    price: 21_600_000,
    capRatePct: 7.3,
    noi: 1_576_800,
  },
};

const deals = new Map<string, ExtractedDeal>();

beforeAll(async () => {
  for (const id of Object.keys(expected)) {
    const file = `${id}.md`;
    const text = await readFile(path.join(samplesDir, file), "utf8");
    deals.set(id, extractor.extract(text, file));
  }
});

describe("rule-based extraction on the sample memos", () => {
  it("extracts all five sample documents", () => {
    expect(deals.size).toBe(5);
  });

  for (const [id, want] of Object.entries(expected)) {
    it(`extracts the key terms for ${want.name}`, () => {
      const deal = deals.get(id)!;
      expect(deal.name).toBe(want.name);
      expect(deal.assetType).toBe(want.assetType);
      expect(deal.city).toBe(want.city);
      expect(deal.state).toBe(want.state);
      expect(deal.price).toBe(want.price);
      expect(deal.capRatePct).toBe(want.capRatePct);
      expect(deal.noi).toBe(want.noi);
      expect(deal.extractedBy).toBe("rule-based-v1");
    });
  }

  it("keeps NOI consistent with price times cap rate on every sample", () => {
    for (const deal of deals.values()) {
      const implied = (deal.price! * deal.capRatePct!) / 100;
      expect(Math.abs(implied - deal.noi!)).toBeLessThan(1);
    }
  });

  it("extracts the secondary fields for the multifamily sample", () => {
    const deal = deals.get("maple-court-apartments")!;
    expect(deal.units).toBe(124);
    expect(deal.yearBuilt).toBe(2009);
    expect(deal.occupancyPct).toBe(94);
    expect(deal.address).toContain("Burnet Road");
  });

  it("extracts square feet for the commercial samples", () => {
    expect(deals.get("harbor-point-logistics")!.squareFeet).toBe(385_000);
    expect(deals.get("whitfield-office-tower")!.squareFeet).toBe(268_000);
    expect(deals.get("desert-rose-retail")!.squareFeet).toBe(86_500);
  });

  it("extracts keys for the hospitality sample", () => {
    expect(deals.get("blue-mesa-hotel")!.keys).toBe(132);
  });

  it("is deterministic: the same document extracts identically twice", async () => {
    const text = await readFile(
      path.join(samplesDir, "maple-court-apartments.md"),
      "utf8",
    );
    const a = extractor.extract(text, "maple-court-apartments.md");
    const b = extractor.extract(text, "maple-court-apartments.md");
    expect(a).toEqual(b);
  });
});
