import { initialize } from "../lib/cloud.ts";
if (process.env.STUDIO_STORAGE !== "neon")
  throw Error("Set STUDIO_STORAGE=neon");
await initialize();
console.log("PostgreSQL trial schema ready");
