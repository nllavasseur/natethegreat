// Turns the chain link package's reference-prices.csv into the prices the app loads.
//   node scripts/build-chain-link-prices.mjs <reference-prices.csv> <YYYY-MM-DD>
import fs from "node:fs";

const [, , file, date] = process.argv;
if (!file || !/^\d{4}-\d{2}-\d{2}$/.test(date || "")) {
  console.error("Usage: node scripts/build-chain-link-prices.mjs <reference-prices.csv> <YYYY-MM-DD>");
  process.exit(1);
}
const split = (line) => [...line.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)].map((m) => m[1].replace(/^"|"$/g, "").replace(/""/g, '"'));
const [head, ...lines] = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "").trim().split(/\r?\n/).map(split);
const rows = lines.map((l) => Object.fromEntries(head.map((h, i) => [h, l[i]])));

// By the foot, and by the length. Only these two come in every size; fittings are in lib/chainLink.ts.
const fabric = {};
const posts = {};
for (const r of rows) {
  const price = Number(r.price_usd);
  if (r.component === "fabric") fabric[[r.finish, r.mesh_in, r.published_gauge_label, r.height_ft].join("|")] = price;
  if (r.component === "pipe_post") posts[[r.finish, r.supplier_size_label, r.stock_length_ft].join("|")] = price;
}
fs.writeFileSync("lib/chainLinkPrices.json", JSON.stringify({ date, fabric, posts }) + "\n");
console.log(Object.keys(fabric).length, "fabric,", Object.keys(posts).length, "posts");
