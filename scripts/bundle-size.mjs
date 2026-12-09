import { readFileSync, readdirSync } from "node:fs";
import { gzipSync } from "node:zlib";

const LIMIT_KB = 100;
let total = 0;
for (const f of readdirSync("dist/assets")) {
  if (f.endsWith(".js")) total += gzipSync(readFileSync(`dist/assets/${f}`)).length;
}
const kb = total / 1024;
console.log(`bundle gzip: ${kb.toFixed(1)} kB (limit ${LIMIT_KB} kB)`);
if (kb > LIMIT_KB) {
  console.error("bundle size gate failed");
  process.exit(1);
}
