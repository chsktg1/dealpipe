import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { ExtractedDeal } from "../types.js";
import type { ExtractionProvider } from "../extraction/provider.js";

/**
 * In-memory deal store. On startup it reads every .txt/.md document in the
 * samples directory and runs it through the configured extraction provider.
 * There is no database to provision, which keeps the project self-contained.
 */
export class DealStore {
  private readonly deals: ExtractedDeal[] = [];

  private constructor(private readonly provider: ExtractionProvider) {}

  static async load(
    samplesDir: string,
    provider: ExtractionProvider,
  ): Promise<DealStore> {
    const store = new DealStore(provider);
    const entries = await readdir(samplesDir);
    const files = entries
      .filter((f) => /\.(txt|md)$/i.test(f))
      .sort((a, b) => a.localeCompare(b));
    for (const file of files) {
      const text = await readFile(path.join(samplesDir, file), "utf8");
      store.deals.push(provider.extract(text, file));
    }
    return store;
  }

  /** Extract and store a single additional document. */
  addDocument(documentText: string, sourceFile: string): ExtractedDeal {
    const deal = this.provider.extract(documentText, sourceFile);
    this.deals.push(deal);
    return deal;
  }

  list(): ExtractedDeal[] {
    return [...this.deals];
  }

  getById(id: string): ExtractedDeal | null {
    return this.deals.find((d) => d.id === id) ?? null;
  }

  get size(): number {
    return this.deals.length;
  }
}
