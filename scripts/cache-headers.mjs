// The game's pictures and sounds keep their names from one build to the next, and without this
// a returning player's browser asks after every one of them again before it draws anything.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const file = ".vercel/output/config.json";
if (existsSync(file)) {
  const config = JSON.parse(readFileSync(file, "utf8"));
  const src = "/(?:game|game-v2)/(.*)";
  config.routes = [
    { src, headers: { "cache-control": "public, max-age=86400, stale-while-revalidate=604800" }, continue: true },
    ...(config.routes ?? []).filter((r) => r.src !== src),
  ];
  writeFileSync(file, JSON.stringify(config, null, 2));
  console.log("cache-headers: pictures and sounds keep for a day");
}
