# Dealpipe

A commercial real estate (CRE) deal-flow analyzer. It ingests deal documents
(offering-memorandum-style memos), extracts the structured deal terms, scores
and ranks the deals against configurable investor criteria with fully
transparent math, and serves the results through a small API and a React
dashboard.

## Quick start

```bash
npm install
npm test          # extraction, scoring, and API tests
npm run build     # builds the dashboard into dist/web
npm start         # API + dashboard on http://localhost:3000
```

On startup the server reads every `.txt` / `.md` document in `samples/`,
extracts its terms, and holds the deals in memory. No database, account, or
API key is needed.

## What is inside

```
samples/                     five synthetic sample deal memos (see below)
src/
  types.ts                   ExtractedDeal, InvestorCriteria, ScoredDeal
  extraction/
    provider.ts              the ExtractionProvider interface
    ruleBasedExtractor.ts    the default deterministic extractor
  scoring/
    scoreDeals.ts            gates, points, and deterministic ranking
  server/
    store.ts                 in-memory store, loads the samples at startup
    app.ts                   Fastify app: API routes + dashboard hosting
    index.ts                 entrypoint
web/                         React dashboard (ranked table, criteria form)
tests/                       vitest suites for extraction, scoring, API
```

## Extraction, honestly

Extraction sits behind a small interface:

```ts
interface ExtractionProvider {
  readonly name: string;
  extract(documentText: string, sourceFile: string): ExtractedDeal;
}
```

The default provider is a **deterministic rule-based extractor**: regular
expressions and heuristics over labeled fields ("Asking Price: $18,400,000",
"Cap Rate: 5.6%") and common prose phrasings ("a cap rate of 6.1%", "net
operating income is $1,997,750"). It is **not** an LLM, it calls no network
API, and it never invents values: a field it cannot find comes back `null`.

The interface is shaped so an LLM-backed provider could replace the default
without touching the store, scoring, or API layers, but no LLM provider ships
in this repository and no output anywhere is faked LLM output.

Known limits of the rule-based approach: memos that phrase terms unusually,
bury them in tables or images, or skip labels will extract fewer fields, and
the extractor does not sanity check a memo against itself beyond what the
tests assert on the bundled samples.

## Scoring, transparently

`POST /api/score` takes investor criteria and returns every deal ranked.

Hard gates (a failed gate makes a deal ineligible and scores it 0):

- cap rate below `minCapRatePct`
- price above `maxPrice`
- NOI below `minNoi`

Points for eligible deals, 100 total:

- **Cap rate, up to 40:** linear scale, 3% earns 0 and 8% earns 40, clamped.
- **Price, up to 20:** `(1 - price / maxPrice) * 20` when a maximum price is
  set, so cheaper deals score higher; otherwise the same shape against a
  fixed $50,000,000 reference.
- **Market, up to 20:** 20 when the deal's city, state, or "City, ST" matches
  a target market, 0 on a miss, a neutral 10 when no targets are set.
- **Asset type, up to 20:** same pattern as market.

Ranking is deterministic: score descending, then cap rate descending, then
property name ascending. The same criteria always produce the same ranking,
and every result carries its per-component breakdown plus human readable
reasons, which is exactly what the dashboard renders.

## API

| Route | Description |
| --- | --- |
| `GET /health` | `{ status, deals }` |
| `GET /api/deals` | every extracted deal |
| `GET /api/deals/:id` | one deal's extracted terms, 404 when unknown |
| `POST /api/score` | body is investor criteria, returns ranked deals with breakdowns |

Example:

```bash
curl -s -X POST localhost:3000/api/score \
  -H 'content-type: application/json' \
  -d '{"minCapRatePct": 5.5, "maxPrice": 25000000, "targetMarkets": ["Austin, TX"], "assetTypes": ["Multifamily"]}'
```

## The sample documents

The five memos in `samples/` are **synthetic**, written for this project:
Maple Court Apartments (Multifamily, Austin), Harbor Point Logistics Center
(Industrial, Savannah), The Whitfield Office Tower (Office, Charlotte),
Desert Rose Retail Plaza (Retail, Phoenix), and Blue Mesa Hotel (Hospitality,
Denver). They are not real offerings, and no real property, tenant, or
financial data appears in them. In each sample the stated NOI equals price
times cap rate, which the test suite asserts.

## Limitations

- In-memory store only: deals reload from `samples/` on restart, and there
  is no persistence, authentication, or multi-user support.
- Document intake is the samples directory at startup; there is no upload
  endpoint yet.
- Extraction quality is bounded by the rule-based provider described above.
- Scores are a screening aid with deliberately simple, published math, not
  an investment recommendation.

## Tests

```bash
npm test
```

Three suites run against the real code paths: extraction correctness on all
five samples (price, cap rate, NOI, asset type, market, plus secondary
fields), scoring determinism and gate behavior, and end-to-end API tests
through Fastify's inject harness.
