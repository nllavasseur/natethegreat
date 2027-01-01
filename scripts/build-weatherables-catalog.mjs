// Turns a Weatherables price file into the vinyl catalog the app loads.
//   node scripts/build-weatherables-catalog.mjs <file.csv> <YYYY-MM-DD>
import fs from "node:fs";

const [, , file, date] = process.argv;
if (!file || !/^\d{4}-\d{2}-\d{2}$/.test(date || "")) {
  console.error("Usage: node scripts/build-weatherables-catalog.mjs <file.csv> <YYYY-MM-DD>");
  process.exit(1);
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (text[i + 1] === '"') cell += text[++i];
      else quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell || row.length) rows.push([...row, cell]);
  const [head, ...body] = rows;
  return body.filter((r) => r.length === head.length).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}

const rows = parseCsv(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
const clean = (s) => s.replace(/\s+/g, " ").trim();
const num = (s) => Number(String(s).match(/[\d.]*\d/)?.[0]);

const panels = {};
const gates = {};
const posts = {};
const caps = {};
// Every other cap for a 4x4 or 5x5 post. Lit ones that come two ways are two of them.
const capStyles = {};
const inserts = {};
const fourByFour = new Set();
const skipped = [];

function put(target, key, price, row) {
  if (!(price > 0) || /undefined|NaN/.test(key)) return skipped.push([key, row["Product name"], row["Variant / dimensions"]]);
  if (target[key] !== undefined && target[key] !== price) {
    console.warn("Two prices, keeping the higher:", key, target[key], price);
    price = Math.max(price, target[key]);
  }
  target[key] = price;
}

for (const row of rows) {
  const name = clean(row["Product name"]);
  const type = row["Product type"];
  const price = Number(row["Retail price (USD)"]);
  const byName = {};
  for (const n of [1, 2, 3]) byName[row[`Option ${n} name`]] = row[`Option ${n} value`];
  const color = byName.Color;

  const fence = name.match(/^(\w+)(?: (Spade|Dogear|Stepped))? (?:Privacy|Semi-Privacy|Pool|Picket) Fence(?: (Single|Double) Gate)?$/);
  if (fence && /^Vinyl .*Fence( Gate)?$/.test(type)) {
    const style = fence[2] === "Dogear" ? `${fence[1]} Dogear` : fence[1];
    const height = num(byName.Height);
    let width = num(byName["Panel Width"]);
    if (!fence[3]) put(panels, [style, color, height, width].join("|"), price, row);
    // Two Savannah double gates are listed as "6X48 in.", a size with no matching single gate.
    else if (/x/i.test(byName["Panel Width"])) skipped.push([row.SKU]);
    else {
      // Double gates go by the width of each side, except this color, listed at the full width.
      if (fence[3] === "Double" && color === "Cedar w/ Black") width /= 2;
      put(gates, [style, color, height, width, fence[3] === "Double" ? "D" : "S"].join("|"), price, row);
    }
  } else if (/^[45] x [45] Vinyl Fence Post$/.test(name)) {
    // Every kind of post costs the same, so the kind isn't part of the key.
    put(posts, [name[0], color, num(byName.Length)].join("|"), price, row);
    if (name[0] === "4") for (const f of row["Found in configurators"].split(";")) fourByFour.add(clean(f).split(" ")[0]);
  } else if (name === "External Cap" && /^[45] in/.test(row["Variant / dimensions"])) {
    put(caps, [num(row["Variant / dimensions"]), color].join("|"), price, row);
  } else if (/ Cap$/.test(name) && /^(Vinyl (Post|Fence)|Solar Post|Low Voltage Post) Cap$/.test(type)) {
    if (row.Availability !== "Available") { skipped.push([row.SKU, "out of stock"]); continue; }
    const style = name.replace(/ Cap$/, "");
    // The Galaxy has an adapter, so one fits both.
    const sizes = style === "Solar Galaxy" ? [4, 5] : [num(byName.Size)];
    const light = rows.some((r) => clean(r["Product name"]) === name && r["Option 3 value"] === "Downward") ? byName.Lighting : "";
    for (const size of sizes) if (size === 4 || size === 5) put(capStyles, [size, color, `${style}${light ? ` ${light.toLowerCase()}` : ""}`].join("|"), price, row);
  } else if (name === "Galvanized Post Insert") {
    const [, size, length] = row["Variant / dimensions"].split(" / ");
    put(inserts, [num(size), num(length)].join("|"), price, row);
  } else if (/^\d-Rail Ranch Rail EZ Pack Panel$/.test(name)) {
    put(panels, [`${name[0]} Rail Horse`, color, 4, 8].join("|"), price, row);
  }
}

const out = { date, fourByFour: [...fourByFour].filter(Boolean).sort(), panels, gates, posts, caps, capStyles, inserts };
fs.writeFileSync("lib/weatherablesVinyl.json", JSON.stringify(out) + "\n");
console.log(Object.fromEntries(Object.entries(out).filter(([, v]) => typeof v === "object").map(([k, v]) => [k, Object.keys(v).length])));
if (skipped.length) console.warn("Skipped", skipped);
