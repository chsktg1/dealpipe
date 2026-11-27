/** Structured deal terms extracted from a deal document. */
export interface ExtractedDeal {
  /** Stable id derived from the source file name. */
  id: string;
  /** Property name, e.g. "Maple Court Apartments". */
  name: string;
  /** Asset type, e.g. "Multifamily", "Industrial", "Office". */
  assetType: string | null;
  /** Market city, e.g. "Austin". */
  city: string | null;
  /** Market state, two letter code, e.g. "TX". */
  state: string | null;
  /** Street address line when the document states one. */
  address: string | null;
  /** Asking price in USD. */
  price: number | null;
  /** Capitalization rate as a percentage, e.g. 5.6 means 5.6%. */
  capRatePct: number | null;
  /** Net operating income in USD per year. */
  noi: number | null;
  /** Unit count for residential assets. */
  units: number | null;
  /** Key count for hospitality assets. */
  keys: number | null;
  /** Rentable square feet for commercial assets. */
  squareFeet: number | null;
  /** Year the property was built. */
  yearBuilt: number | null;
  /** Occupancy as a percentage, e.g. 94 means 94%. */
  occupancyPct: number | null;
  /** Name of the extraction provider that produced this record. */
  extractedBy: string;
  /** Source document file name. */
  sourceFile: string;
}

/** Investor criteria a deal set is scored against. Every field is optional. */
export interface InvestorCriteria {
  /** Deals below this cap rate (percent) are gated out. */
  minCapRatePct?: number;
  /** Deals above this asking price (USD) are gated out. */
  maxPrice?: number;
  /** Deals below this NOI (USD) are gated out. */
  minNoi?: number;
  /**
   * Preferred markets. Entries can be a city ("Austin"), a state ("TX"),
   * or a city and state pair ("Austin, TX"). Matching deals earn points.
   */
  targetMarkets?: string[];
  /** Preferred asset types ("Multifamily"). Matching deals earn points. */
  assetTypes?: string[];
}

/** Per-component score detail so the math stays transparent. */
export interface ScoreBreakdown {
  capRate: number;
  price: number;
  market: number;
  assetType: number;
}

export interface ScoredDeal {
  deal: ExtractedDeal;
  /** Total score from 0 to 100. Gated out deals score 0. */
  score: number;
  breakdown: ScoreBreakdown;
  /** False when the deal fails a hard gate in the criteria. */
  eligible: boolean;
  /** Human readable notes: gate failures, matches, and misses. */
  reasons: string[];
}
