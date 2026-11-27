import Fastify, { type FastifyInstance } from "fastify";
import fastifyStatic from "@fastify/static";
import { existsSync } from "node:fs";
import path from "node:path";
import type { InvestorCriteria } from "../types.js";
import { scoreDeals } from "../scoring/scoreDeals.js";
import type { DealStore } from "./store.js";

export interface AppOptions {
  /** Directory with the built dashboard (dist/web). Served when present. */
  webDir?: string;
  logger?: boolean;
}

/**
 * Builds the Dealpipe API:
 *   GET  /health          service status and deal count
 *   GET  /api/deals       every extracted deal
 *   GET  /api/deals/:id   one deal's extracted terms
 *   POST /api/score       body: InvestorCriteria, returns ranked deals
 * When a built dashboard exists it is served at / with SPA fallback.
 */
export async function buildApp(
  store: DealStore,
  opts: AppOptions = {},
): Promise<FastifyInstance> {
  const app = Fastify({ logger: opts.logger ?? false });

  app.get("/health", async () => ({ status: "ok", deals: store.size }));

  app.get("/api/deals", async () => ({ deals: store.list() }));

  app.get<{ Params: { id: string } }>("/api/deals/:id", async (req, reply) => {
    const deal = store.getById(req.params.id);
    if (!deal) {
      return reply.code(404).send({ error: `No deal with id ${req.params.id}` });
    }
    return { deal };
  });

  app.post<{ Body: InvestorCriteria }>("/api/score", async (req) => {
    const criteria = sanitizeCriteria(req.body ?? {});
    const results = scoreDeals(store.list(), criteria);
    return {
      criteria,
      eligibleCount: results.filter((r) => r.eligible).length,
      results,
    };
  });

  if (opts.webDir && existsSync(opts.webDir)) {
    await app.register(fastifyStatic, {
      root: opts.webDir,
      prefix: "/",
      wildcard: false,
    });
    // SPA fallback: non-API GETs that are not files return the dashboard.
    app.setNotFoundHandler((req, reply) => {
      if (req.method === "GET" && !req.url.startsWith("/api")) {
        return reply.sendFile("index.html");
      }
      return reply.code(404).send({ error: "Not found" });
    });
  }

  return app;
}

/** Drops anything that is not a known, well-typed criteria field. */
function sanitizeCriteria(body: unknown): InvestorCriteria {
  if (typeof body !== "object" || body === null) return {};
  const b = body as Record<string, unknown>;
  const criteria: InvestorCriteria = {};
  if (typeof b.minCapRatePct === "number") criteria.minCapRatePct = b.minCapRatePct;
  if (typeof b.maxPrice === "number") criteria.maxPrice = b.maxPrice;
  if (typeof b.minNoi === "number") criteria.minNoi = b.minNoi;
  if (Array.isArray(b.targetMarkets)) {
    criteria.targetMarkets = b.targetMarkets.filter(
      (v): v is string => typeof v === "string",
    );
  }
  if (Array.isArray(b.assetTypes)) {
    criteria.assetTypes = b.assetTypes.filter(
      (v): v is string => typeof v === "string",
    );
  }
  return criteria;
}

export function defaultWebDir(): string {
  return path.resolve(process.cwd(), "dist/web");
}
