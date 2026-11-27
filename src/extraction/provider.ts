import type { ExtractedDeal } from "../types.js";

/**
 * Extraction providers turn one raw deal document into structured terms.
 *
 * The interface is deliberately small so a different provider, for example
 * one backed by a large language model, can slot in without touching the
 * store, scoring, or API layers. The default provider in this repository is
 * the deterministic rule-based extractor in this folder. Nothing here calls
 * a network API and nothing requires an API key.
 */
export interface ExtractionProvider {
  readonly name: string;
  extract(documentText: string, sourceFile: string): ExtractedDeal;
}
