import type { ExtractedDeal } from "../types.js";
import type { ExtractionProvider } from "./provider.js";

/**
 * Deterministic, rule-based extractor.
 *
 * It reads the labeled fields and the common prose phrasings used in the
 * sample offering memos ("asking price of $X", "a cap rate of Y%", "net
 * operating income is $Z") with regular expressions and small heuristics.
 * Given the same input text it always returns the same output, which is
 * what makes the extraction layer testable offline.
 *
 * Honest limitation: this is not an LLM and it does not understand free
 * form documents. Memos that phrase terms differently, bury them in
 * tables, or omit labels will extract fewer fields. See the README.
 */
export class RuleBasedExtractor implements ExtractionProvider {
  readonly name = "rule-based-v1";

  extract(documentText: string, sourceFile: string): ExtractedDeal {
    const text = documentText.replace(/\r\n/g, "\n");

    const name =
      labeledValue(text, "Property") ??
      firstHeading(text) ??
      titleFromFileName(sourceFile);

    const market = parseMarket(text);
    const price =
      moneyAfterLabel(text, ["Asking Price", "Price"]) ??
      moneyInPhrase(text, /asking price of\s+\$([\d,]+(?:\.\d+)?)/i);
    const capRatePct =
      percentAfterLabel(text, ["Cap Rate"]) ??
      percentInPhrase(text, /cap rate of\s+([\d.]+)\s*%/i);
    const noi =
      moneyAfterLabel(text, ["NOI", "Net Operating Income"]) ??
      moneyInPhrase(text, /net operating income (?:is|of)\s+\$([\d,]+(?:\.\d+)?)/i);

    return {
      id: idFromFileName(sourceFile),
      name,
      assetType: labeledValue(text, "Asset Type"),
      city: market?.city ?? null,
      state: market?.state ?? null,
      address: labeledValue(text, "Address"),
      price,
      capRatePct,
      noi,
      units: integerAfterLabel(text, ["Units"]),
      keys: integerAfterLabel(text, ["Keys"]),
      squareFeet: integerAfterLabel(text, [
        "Rentable Square Feet",
        "Square Feet",
      ]),
      yearBuilt: integerAfterLabel(text, ["Year Built"]),
      occupancyPct: percentAfterLabel(text, ["Occupancy"]),
      extractedBy: this.name,
      sourceFile,
    };
  }
}

function idFromFileName(sourceFile: string): string {
  return sourceFile
    .replace(/\.[^.]+$/, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function titleFromFileName(sourceFile: string): string {
  return idFromFileName(sourceFile)
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function firstHeading(text: string): string | null {
  const m = text.match(/^##\s+(.+)$/m);
  return m ? m[1].trim() : null;
}

/** Reads "Label: value" lines. Returns the raw value or null. */
function labeledValue(text: string, label: string): string | null {
  const re = new RegExp(`^\\s*${escapeRegExp(label)}\\s*:\\s*(.+)$`, "im");
  const m = text.match(re);
  return m ? m[1].trim() : null;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseMoney(raw: string): number {
  return Number(raw.replace(/,/g, ""));
}

/** First labeled money value across the candidate labels, in order. */
function moneyAfterLabel(text: string, labels: string[]): number | null {
  for (const label of labels) {
    const raw = labeledValue(text, label);
    if (raw) {
      const m = raw.match(/\$?\s*([\d,]+(?:\.\d+)?)/);
      if (m) return parseMoney(m[1]);
    }
  }
  return null;
}

function moneyInPhrase(text: string, re: RegExp): number | null {
  const m = text.match(re);
  return m ? parseMoney(m[1]) : null;
}

function percentAfterLabel(text: string, labels: string[]): number | null {
  for (const label of labels) {
    const raw = labeledValue(text, label);
    if (raw) {
      const m = raw.match(/([\d.]+)\s*%?/);
      if (m) return Number(m[1]);
    }
  }
  return null;
}

function percentInPhrase(text: string, re: RegExp): number | null {
  const m = text.match(re);
  return m ? Number(m[1]) : null;
}

function integerAfterLabel(text: string, labels: string[]): number | null {
  for (const label of labels) {
    const raw = labeledValue(text, label);
    if (raw) {
      const m = raw.match(/([\d,]+)/);
      if (m) return Number(m[1].replace(/,/g, ""));
    }
  }
  return null;
}

function parseMarket(text: string): { city: string; state: string } | null {
  const raw = labeledValue(text, "Market");
  if (raw) {
    const m = raw.match(/^(.+?),\s*([A-Z]{2})\b/);
    if (m) return { city: m[1].trim(), state: m[2] };
  }
  const address = labeledValue(text, "Address");
  if (address) {
    const m = address.match(/,\s*([^,]+),\s*([A-Z]{2})\s+\d{5}/);
    if (m) return { city: m[1].trim(), state: m[2] };
  }
  return null;
}
