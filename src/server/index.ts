import path from "node:path";
import { RuleBasedExtractor } from "../extraction/ruleBasedExtractor.js";
import { DealStore } from "./store.js";
import { buildApp, defaultWebDir } from "./app.js";

const port = Number(process.env.PORT ?? 3000);
const samplesDir =
  process.env.SAMPLES_DIR ?? path.resolve(process.cwd(), "samples");

const store = await DealStore.load(samplesDir, new RuleBasedExtractor());
const app = await buildApp(store, { webDir: defaultWebDir(), logger: true });

await app.listen({ port, host: "0.0.0.0" });
console.log(`Dealpipe listening on http://localhost:${port} with ${store.size} deals`);
