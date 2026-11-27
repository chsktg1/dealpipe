import type {
  ExtractedDeal,
  InvestorCriteria,
  ScoreBreakdown,
  ScoredDeal,
} from "../types.js";

/**
 * Transparent scoring. Every number below is computed with plain arithmetic
 * that a reader can reproduce by hand:
 *
 * Hard gates (a failed gate makes the deal ineligible, score 0):
 *   - cap rate below criteria.minCapRatePct
 *   - price above criteria.maxPrice
 *   - NOI below criteria.minNoi
 *
 * Points for eligible deals, 100 total:
 *   - Cap rate, up to 40: linear scale from 3% (0 points) to 8% (40 points),
 *     clamped at both ends.
 *   - Price, up to 20: when maxPrice is set, (1 - price / maxPrice) * 20,
 *     so a cheaper deal scores higher. Without maxPrice, the same shape is
 *     applied against a fixed $50,000,000 reference.
 *   - Market, up to 20: 20 when the deal city or state matches a target
 *     market, 0 when targets are set and none match, a neutral 10 when no
 *     targets are set.
 *   - Asset type, up to 20: same pattern as market.
 *
 * Ranking is fully deterministic: score descending, then cap rate
 * descending, then property name ascending as the final tie break.
 */

const CAP_RATE_FLOOR_PCT = 3;
const CAP_RATE_CEIL_PCT = 8;
const PRICE_REFERENCE_USD = 50_000_000;

export function scoreDeals(
  deals: ExtractedDeal[],
  criteria: InvestorCriteria,
): ScoredDeal[] {
  const scored = deals.map((deal) => scoreOne(deal, criteria));
  scored.sort(compareScored);
  return scored;
}

function compareScored(a: ScoredDeal, b: ScoredDeal): number {
  if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
  if (b.score !== a.score) return b.score - a.score;
  const capA = a.deal.capRatePct ?? -1;
  const capB = b.deal.capRatePct ?? -1;
  if (capB !== capA) return capB - capA;
  return a.deal.name.localeCompare(b.deal.name);
}

function scoreOne(deal: ExtractedDeal, criteria: InvestorCriteria): ScoredDeal {
  const reasons: string[] = [];
  const breakdown: ScoreBreakdown = { capRate: 0, price: 0, market: 0, assetType: 0 };
  let eligible = true;

  if (
    criteria.minCapRatePct !== undefined &&
    (deal.capRatePct === null || deal.capRatePct < criteria.minCapRatePct)
  ) {
    eligible = false;
    reasons.push(
      `Cap rate ${fmtPct(deal.capRatePct)} is below the minimum ${criteria.minCapRatePct}%`,
    );
  }
  if (
    criteria.maxPrice !== undefined &&
    (deal.price === null || deal.price > criteria.maxPrice)
  ) {
    eligible = false;
    reasons.push(
      `Price ${fmtMoney(deal.price)} is above the maximum $${criteria.maxPrice.toLocaleString()}`,
    );
  }
  if (
    criteria.minNoi !== undefined &&
    (deal.noi === null || deal.noi < criteria.minNoi)
  ) {
    eligible = false;
    reasons.push(
      `NOI ${fmtMoney(deal.noi)} is below the minimum $${criteria.minNoi.toLocaleString()}`,
    );
  }

  if (!eligible) {
    return { deal, score: 0, breakdown, eligible, reasons };
  }

  breakdown.capRate = capRatePoints(deal.capRatePct);
  breakdown.price = pricePoints(deal.price, criteria.maxPrice);
  breakdown.market = matchPoints(
    criteria.targetMarkets,
    marketKeys(deal),
    `Market ${deal.city ?? "?"}, ${deal.state ?? "?"} matches a target market`,
    `Market ${deal.city ?? "?"}, ${deal.state ?? "?"} is not a target market`,
    reasons,
  );
  breakdown.assetType = matchPoints(
    criteria.assetTypes,
    deal.assetType ? [deal.assetType.toLowerCase()] : [],
    `Asset type ${deal.assetType} matches a target asset type`,
    `Asset type ${deal.assetType ?? "unknown"} is not a target asset type`,
    reasons,
  );

  const score = round2(
    breakdown.capRate + breakdown.price + breakdown.market + breakdown.assetType,
  );
  return { deal, score, breakdown, eligible, reasons };
}

function capRatePoints(capRatePct: number | null): number {
  if (capRatePct === null) return 0;
  const scaled =
    (capRatePct - CAP_RATE_FLOOR_PCT) / (CAP_RATE_CEIL_PCT - CAP_RATE_FLOOR_PCT);
  return round2(clamp(scaled, 0, 1) * 40);
}

function pricePoints(price: number | null, maxPrice?: number): number {
  if (price === null) return 0;
  const reference = maxPrice ?? PRICE_REFERENCE_USD;
  return round2(clamp(1 - price / reference, 0, 1) * 20);
}

function marketKeys(deal: ExtractedDeal): string[] {
  const keys: string[] = [];
  if (deal.state) keys.push(deal.state.toLowerCase());
  if (deal.city) keys.push(deal.city.toLowerCase());
  if (deal.city && deal.state) keys.push(`${deal.city}, ${deal.state}`.toLowerCase());
  return keys;
}

/**
 * Shared market / asset-type logic: 20 for a match, 0 for a miss when
 * targets are set, neutral 10 when no targets are set.
 */
function matchPoints(
  targets: string[] | undefined,
  dealKeys: string[],
  matchReason: string,
  missReason: string,
  reasons: string[],
): number {
  if (!targets || targets.length === 0) return 10;
  const normalized = targets.map((t) => t.trim().toLowerCase());
  const hit = dealKeys.some((k) => normalized.includes(k));
  reasons.push(hit ? matchReason : missReason);
  return hit ? 20 : 0;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function fmtPct(v: number | null): string {
  return v === null ? "unknown" : `${v}%`;
}

function fmtMoney(v: number | null): string {
  return v === null ? "unknown" : `$${v.toLocaleString()}`;
}
