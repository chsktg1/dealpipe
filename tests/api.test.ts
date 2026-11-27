import { describe, it, expect, beforeAll, afterAll } from "vitest";
import path from "node:path";
import type { FastifyInstance } from "fastify";
import { DealStore } from "../src/server/store.js";
import { RuleBasedExtractor } from "../src/extraction/ruleBasedExtractor.js";
import { buildApp } from "../src/server/app.js";

let app: FastifyInstance;

beforeAll(async () => {
  const store = await DealStore.load(
    path.resolve(process.cwd(), "samples"),
    new RuleBasedExtractor(),
  );
  app = await buildApp(store);
});

afterAll(async () => {
  await app.close();
});

describe("API end to end", () => {
  it("reports health with the loaded deal count", async () => {
    const res = await app.inject({ method: "GET", url: "/health" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: "ok", deals: 5 });
  });

  it("lists all extracted deals", async () => {
    const res = await app.inject({ method: "GET", url: "/api/deals" });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.deals).toHaveLength(5);
    const names = body.deals.map((d: { name: string }) => d.name);
    expect(names).toContain("Maple Court Apartments");
    expect(names).toContain("Blue Mesa Hotel");
  });

  it("returns one deal's extracted terms by id", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/deals/whitfield-office-tower",
    });
    expect(res.statusCode).toBe(200);
    const { deal } = res.json();
    expect(deal.price).toBe(47_900_000);
    expect(deal.capRatePct).toBe(6.8);
    expect(deal.noi).toBe(3_257_200);
    expect(deal.assetType).toBe("Office");
  });

  it("returns 404 for an unknown deal id", async () => {
    const res = await app.inject({ method: "GET", url: "/api/deals/nope" });
    expect(res.statusCode).toBe(404);
  });

  it("scores and ranks deals against posted criteria", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/score",
      payload: {
        minCapRatePct: 5.5,
        maxPrice: 25_000_000,
        targetMarkets: ["Austin, TX"],
        assetTypes: ["Multifamily"],
      },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    // Only Maple Court (5.6% cap, $18.4M, Austin, Multifamily) and Blue Mesa
    // (7.3% cap, $21.6M) pass both gates.
    expect(body.eligibleCount).toBe(2);
    expect(body.results[0].deal.id).toBe("maple-court-apartments");
    expect(body.results[0].breakdown.market).toBe(20);
    expect(body.results[0].breakdown.assetType).toBe(20);
    const gated = body.results.filter(
      (r: { eligible: boolean }) => !r.eligible,
    );
    expect(gated).toHaveLength(3);
  });

  it("accepts an empty criteria body and ranks everything", async () => {
    const res = await app.inject({ method: "POST", url: "/api/score", payload: {} });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.results).toHaveLength(5);
    expect(body.eligibleCount).toBe(5);
  });
});
