import { useEffect, useMemo, useState } from "react";

interface ExtractedDeal {
  id: string;
  name: string;
  assetType: string | null;
  city: string | null;
  state: string | null;
  price: number | null;
  capRatePct: number | null;
  noi: number | null;
  units: number | null;
  keys: number | null;
  squareFeet: number | null;
  yearBuilt: number | null;
  occupancyPct: number | null;
  extractedBy: string;
  sourceFile: string;
}

interface ScoredDeal {
  deal: ExtractedDeal;
  score: number;
  breakdown: { capRate: number; price: number; market: number; assetType: number };
  eligible: boolean;
  reasons: string[];
}

const ASSET_TYPES = ["Multifamily", "Industrial", "Office", "Retail", "Hospitality"];

function money(v: number | null): string {
  return v === null ? "—" : `$${v.toLocaleString()}`;
}

function Bar({ value, max }: { value: number; max: number }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <span className="bar">
      <span className="barFill" style={{ width: `${pct}%` }} />
    </span>
  );
}

export function App() {
  const [results, setResults] = useState<ScoredDeal[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [minCapRate, setMinCapRate] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [minNoi, setMinNoi] = useState("");
  const [markets, setMarkets] = useState("");
  const [assetTypes, setAssetTypes] = useState<string[]>([]);

  const criteria = useMemo(() => {
    const c: Record<string, unknown> = {};
    if (minCapRate !== "") c.minCapRatePct = Number(minCapRate);
    if (maxPrice !== "") c.maxPrice = Number(maxPrice);
    if (minNoi !== "") c.minNoi = Number(minNoi);
    const m = markets.split(",").map((s) => s.trim()).filter(Boolean);
    if (m.length) c.targetMarkets = m;
    if (assetTypes.length) c.assetTypes = assetTypes;
    return c;
  }, [minCapRate, maxPrice, minNoi, markets, assetTypes]);

  useEffect(() => {
    const t = setTimeout(() => {
      fetch("/api/score", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(criteria),
      })
        .then((r) => r.json())
        .then((data) => {
          setResults(data.results ?? []);
          setError(null);
        })
        .catch((e) => setError(String(e)));
    }, 200);
    return () => clearTimeout(t);
  }, [criteria]);

  const toggleAsset = (a: string) =>
    setAssetTypes((prev) =>
      prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a],
    );

  return (
    <main className="page">
      <header>
        <h1>Dealpipe</h1>
        <p className="sub">
          Commercial real estate deal-flow analyzer. Terms are extracted from the
          bundled sample offering memos, then every deal is scored against your
          criteria with the math shown.
        </p>
      </header>

      <section className="criteria">
        <h2>Investor criteria</h2>
        <div className="grid">
          <label>
            Min cap rate %
            <input
              type="number"
              step="0.1"
              value={minCapRate}
              onChange={(e) => setMinCapRate(e.target.value)}
              placeholder="e.g. 5.5"
            />
          </label>
          <label>
            Max price $
            <input
              type="number"
              step="100000"
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              placeholder="e.g. 25000000"
            />
          </label>
          <label>
            Min NOI $
            <input
              type="number"
              step="50000"
              value={minNoi}
              onChange={(e) => setMinNoi(e.target.value)}
              placeholder="e.g. 1000000"
            />
          </label>
          <label>
            Target markets (comma separated, city or ST)
            <input
              type="text"
              value={markets}
              onChange={(e) => setMarkets(e.target.value)}
              placeholder="e.g. Austin, TX"
            />
          </label>
        </div>
        <div className="assets">
          {ASSET_TYPES.map((a) => (
            <label key={a} className="check">
              <input
                type="checkbox"
                checked={assetTypes.includes(a)}
                onChange={() => toggleAsset(a)}
              />
              {a}
            </label>
          ))}
        </div>
      </section>

      {error && <p className="error">Could not load deals: {error}</p>}

      <section>
        <h2>Ranked deals</h2>
        <table className="deals">
          <thead>
            <tr>
              <th>#</th>
              <th>Property</th>
              <th>Market</th>
              <th>Type</th>
              <th>Price</th>
              <th>Cap</th>
              <th>NOI</th>
              <th>Score</th>
              <th>Breakdown (cap / price / market / type)</th>
            </tr>
          </thead>
          <tbody>
            {results.map((r, i) => (
              <tr key={r.deal.id} className={r.eligible ? "" : "out"}>
                <td>{i + 1}</td>
                <td>
                  <strong>{r.deal.name}</strong>
                  <div className="src">
                    {r.deal.sourceFile} · extracted by {r.deal.extractedBy}
                  </div>
                  {r.reasons.length > 0 && (
                    <div className="reasons">{r.reasons.join(" · ")}</div>
                  )}
                </td>
                <td>
                  {r.deal.city}, {r.deal.state}
                </td>
                <td>{r.deal.assetType}</td>
                <td>{money(r.deal.price)}</td>
                <td>{r.deal.capRatePct === null ? "—" : `${r.deal.capRatePct}%`}</td>
                <td>{money(r.deal.noi)}</td>
                <td className="score">{r.eligible ? r.score.toFixed(1) : "gated out"}</td>
                <td>
                  <div className="bd">
                    <span>{r.breakdown.capRate.toFixed(1)}</span>
                    <Bar value={r.breakdown.capRate} max={40} />
                    <span>{r.breakdown.price.toFixed(1)}</span>
                    <Bar value={r.breakdown.price} max={20} />
                    <span>{r.breakdown.market.toFixed(1)}</span>
                    <Bar value={r.breakdown.market} max={20} />
                    <span>{r.breakdown.assetType.toFixed(1)}</span>
                    <Bar value={r.breakdown.assetType} max={20} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="foot">
          Scoring: cap rate up to 40 points on a 3% to 8% linear scale, price up to
          20, target market up to 20, target asset type up to 20. Minimum cap rate,
          maximum price, and minimum NOI act as hard gates. Full formula in the
          README.
        </p>
      </section>
    </main>
  );
}
