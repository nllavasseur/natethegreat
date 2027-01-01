// Rebuilds lib/homesteadVinyl.json from Homestead's style pages: node scripts/build-homestead-catalog.mjs <YYYY-MM-DD>
// Regular retail for standard orders, in white and whatever else each part comes in. It reads slowly on purpose.
import fs from "fs";
import os from "os";
import path from "path";

const SITE = "https://homesteadvinyl.com/";
const date = process.argv[2];
if (!/^\d{4}-\d\d-\d\d$/.test(date ?? "")) throw new Error("Give it the date you're reading their prices, like 2027-01-02.");
const KEEP = path.join(os.tmpdir(), `homestead-${date}`);
fs.mkdirSync(KEEP, { recursive: true });

const PICKETS = { closed: "Closed Picket", straight: "Straight Picket", scalloped: "Scalloped Picket" };
// Their style number, then the app's name for it.
const NAMES = {
  290: "Classic Privacy", 265: "Premium Privacy", 390: "Horizontal Privacy", 270: "Lattice Privacy", 275: "Closed Picket Privacy", 280: "Straight Picket Privacy", 285: "Scalloped Picket Privacy",
  305: "Semi-Privacy", 300: "Shadowbox", 380: "Horizontal Semi-Privacy", 210: "Pool Picket", 215: `${PICKETS.closed} 215`, 220: `${PICKETS.closed} 220`, 225: `${PICKETS.closed} 225`, 230: `${PICKETS.closed} 230`,
  255: `${PICKETS.straight} 255`, 260: `${PICKETS.straight} 260`, 235: `${PICKETS.straight} 235`, 240: `${PICKETS.straight} 240`, 370: `${PICKETS.scalloped} 370`, 245: `${PICKETS.scalloped} 245`, 250: `${PICKETS.scalloped} 250`,
  "2RR": "2 Rail", "3RR": "3 Rail", "4RR": "4 Rail", CBK: "Crossbuck"
};
const RAILS = { "2RR": 2, "3RR": 3, "4RR": 4, CBK: 4 };
// One-color pages: a color of a style above.
const COLORED = {
  "DKW266-6": ["290", 6, "Dark walnut"], "266-5-COA": ["290", 5, "Gray wood"], "266-6-COA": ["290", 6, "Gray wood"], "265-5DRF": ["290", 5, "Driftwood"], "266-6DRF": ["290", 6, "Driftwood"],
  "266-6-WCOA": ["290", 6, "Gray wood with white"], "265-6-WT": ["265", 6, "Tan with white"]
};
const CATEGORIES = ["privacy-fencing", "semi-privacy-fencing", "ranch-rail-fencing", "pool-fencing", "vinyl-fencing-wood-grain-cedar-products", "picket-fencing/closed-picket/7-8x1-5-picket", "picket-fencing/closed-picket/7-8x3-picket", "picket-fencing/straight-picket/7-8-x-1-5-picket", "picket-fencing/straight-picket/7-8x3-picket", "picket-fencing/scalloped-picket/7-8x1-5-picket", "picket-fencing/scalloped-picket/7-8x3-picket"];

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function page(url) {
  const file = path.join(KEEP, url.replace(SITE, "").replace(/[^a-z0-9.-]+/gi, "_"));
  if (fs.existsSync(file)) return fs.readFileSync(file, "utf8");
  await wait(1500);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} from ${url}`);
  const text = await res.text();
  fs.writeFileSync(file, text);
  return text;
}
const plain = (s) => s.replace(/<[^>]+>/g, " ").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, "&").replace(/[”“″]/g, '"').replace(/[’′]/g, "'").replace(/\s+/g, " ").trim();
const extra = (s) => Number(s.match(/\+ \$([\d,.]+)/)?.[1].replace(/,/g, "") ?? 0);
const cents = (n) => Math.round(n * 100) / 100;

function read(html) {
  const sku = plain(html.match(/itemprop="sku"[^>]*>([^<]*)/)?.[1] ?? "");
  const parts = {};
  for (const section of html.split(/<h2>Select /).slice(1)) {
    const rows = section.slice(0, section.indexOf("</table>")).split(/<tr><td/).slice(1).map((r) => {
      const cells = r.split("<td>");
      const options = Object.fromEntries([...r.matchAll(/<label class="control-label" for="select_[^"]*">([^<]*)<\/label>[\s\S]*?<select[^>]*>([\s\S]*?)<\/select>/g)].map((o) => [plain(o[1]), [...o[2].matchAll(/<option[^>]*>([^<]*)/g)].map((x) => plain(x[1]))]));
      return { name: plain(cells[1] ?? ""), price: Number(plain(cells[2] ?? "").replace(/[$,]/g, "")), options };
    });
    const what = section.slice(0, 14).match(/Panel|Rail|Post|Gate|Cap/)?.[0];
    if (what) parts[what] = [...(parts[what] ?? []), ...rows];
  }
  return { sku, parts };
}

const out = { date, panels: {}, gates: {}, posts: {}, caps: {}, inserts: {}, assembled: [], check: [] };
const put = (list, key, price) => {
  if (!(price > 0)) throw new Error(`No price for ${key}`);
  if (list[key] && Math.abs(list[key] - price) > 0.005) console.log(`Two prices for ${key}: ${list[key]} and ${price}. Kept the higher.`);
  list[key] = Math.max(list[key] ?? 0, cents(price));
};
const urls = new Set();
for (const c of CATEGORIES) {
  const html = await page(`${SITE}fencing/${c}`);
  for (const m of html.slice(html.indexOf('id="maincontent"')).matchAll(/href="(https:\/\/homesteadvinyl\.com\/[0-9a-z][^"/]*\.html)"/g)) urls.add(m[1]);
}
for (const url of urls) {
  const { sku, parts } = read(await page(url));
  const colored = COLORED[sku];
  const number = colored?.[0] ?? sku.split("-")[0];
  const name = NAMES[number] && `Homestead ${NAMES[number]}`;
  if (!name) { console.log(`Skipped ${sku}, ${url}`); continue; }
  const height = colored?.[1] ?? (RAILS[number] ? 4 : Number(sku.split("-")[1]));
  // Their price in each color it comes in.
  const inColors = (item) => (colored ? [[colored[2], item.price]] : (item.options.Color ?? ["White"]).filter((c) => !/Walnut/.test(c)).map((c) => [c.split(" +")[0].trim(), item.price + extra(c)]));
  // A white frame goes on white posts.
  const ofPost = (item) => (/ with white$/.test(colored?.[2] ?? "") ? [["White", item.price]] : inColors(item));
  const styles = (item) => [name, ...(item.options["Picket Caps"] ? [`${name} Dogear`] : [])];
  const isRail = Boolean(RAILS[number]);
  const isCross = number === "CBK";

  for (const item of parts[isRail && parts.Rail ? "Rail" : "Panel"] ?? []) {
    if (/Reinforced/.test(item.name) || (isRail && /192/.test(item.name))) continue;
    const feet = isCross ? 7.75 : isRail ? 8 : Math.round(Number(item.name.match(/x (\d+(?:\.\d+)?)"/)?.[1] ?? Number(item.name.match(/x ?(\d)' ?L/)?.[1]) * 12) / 12);
    if (!feet) throw new Error(`What width is ${item.name}?`);
    for (const [color, price] of inColors(item)) for (const s of styles(item)) put(out.panels, `${s}|${color}|${height}|${feet}`, price * (RAILS[number] ?? 1));
  }
  for (const item of parts.Gate ?? []) {
    const size = isRail ? item.name.match(/(\d+)'/)?.[1] : item.name.match(/^\d'.*?(?:x|Tall) ?x? ?(\d+)(?:'|")/)?.[1] ?? item.name.match(/ (\d+)" /)?.[1];
    const inches = Number(size) > 20 ? Number(size) : Number(size) * 12;
    if (![48, 72, 96, 144, 168].includes(inches)) throw new Error(`What size is ${sku} ${item.name}?`);
    // "Double sided latch" is on their singles too, so it goes by the width.
    const kind = inches >= 96 ? "D" : "S";
    if (item.options.Assembled) for (const s of styles(item)) out.assembled.push(`${s}|${height}`);
    for (const [color, price] of inColors(item)) for (const s of styles(item)) put(out.gates, `${s}|${color}|${height}|${inches}|${kind}`, price);
  }
  for (const item of parts.Post ?? []) {
    if (/Cap/.test(item.name)) { (parts.Cap ??= []).push(item); continue; }
    const size = Number(item.name.match(/^(\d)/)[1]);
    const long = item.name.match(/^\d"? ?x ?\d"? ?x ?(\d+)("|')/i);
    const given = long && (Number(long[1]) < 20 ? Number(long[1]) * 12 : Number(long[1]));
    if (/Insert/.test(item.name)) { put(out.inserts, `${size}|${given}`, item.price); continue; }
    const kind = item.name.match(/Line|End|Corner|3.?Way|4.?Way|Blank/i)?.[0].toLowerCase().replace(/(\d).way/, "$1-way");
    if (!kind) throw new Error(`What post is ${item.name}?`);
    const lengths = item.options["Post Length"] ?? item.options["Post Height"];
    for (const l of lengths ?? [`${given}"`]) {
      const n = Number(l.match(/\d+/)[0]);
      const length = n < 20 ? n * 12 : n;
      for (const [color, price] of ofPost(item)) put(out.posts, `${name}|${height}|${size}|${length}|${color}|${kind}`, price + (lengths ? extra(l) : 0));
    }
  }
  for (const item of parts.Cap ?? []) {
    const type = item.name.match(/Pyramid|Classic|Gothic|Ball/)?.[0];
    if (type) for (const [color, price] of ofPost(item)) put(out.caps, `${item.name.match(/^(\d)/)[1]}|${color}|${type}`, price);
  }
}
// Caps that aren't on any fence's page. Their solar ones come by the box.
for (const [style, slug, sizes] of [["New England", "newengland", [4, 5]], ["Cape May", "cape-may", [4, 5]], ["Haven", "haven", [4, 5]], ["Neptune", "neptune", [4, 5]], ["Horsehead", "horsehead", [5]], ["Solar Cape May", "cape-may-solar", [4, 5]], ["Solar Neptune", "neptune-solar", [4, 5]], ["Solar Galaxy", "galaxy-solar", [4, 5]]])
  for (const size of sizes) {
    const html = await page(`${SITE}${style === "Solar Galaxy" && size === 5 ? "5-x-5-solar-post-cap" : `${size}-x-${size}-post-${slug}-cap`}.html`);
    const price = Number(html.match(/itemprop="price" content="([\d.]+)"/)?.[1] ?? html.match(/data-price-amount="([\d.]+)"/)?.[1]);
    put(out.caps, `${size}|White|${style}`, price);
    const tan = plain(html.match(/<option[^>]*>\s*(Tan[^<]*)/)?.[1] ?? "").match(/\$([\d.,]+)/)?.[1];
    if (tan) put(out.caps, `${size}|Tan|${style}`, price + Number(tan.replace(/,/g, "")));
  }
// Their 4' lattice page lists caps where its posts should be. Every other 4' style on a 5x5 post has the same ones at the same price.
for (const [key, price] of Object.entries(out.posts)) if (key.startsWith("Homestead Straight Picket Privacy|4|")) { const mine = key.replace("Straight Picket", "Lattice"); if (!out.posts[mine]) { out.posts[mine] = price; out.check.push(mine); } }
// A shorter panel that costs more than a taller or longer one of the same style is likely an old price on their site.
for (const [key, price] of Object.entries(out.panels)) {
  const [s, c, h, w] = key.split("|");
  const dearer = Object.entries(out.panels).filter(([k, p]) => { const [s2, c2, h2, w2] = k.split("|"); return s2 === s && c2 === c && p > price && ((+h2 < +h && w2 === w) || (h2 === h && +w2 < +w)); });
  if (dearer.length) out.check.push(key);
}
out.assembled = [...new Set(out.assembled)].sort();
out.check.sort();
fs.writeFileSync("lib/homesteadVinyl.json", JSON.stringify(out, null, 0).replace(/","/g, '",\n"').replace(/,"(?=Homestead|\d)/g, ',\n"') + "\n");
console.log(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, typeof v === "string" ? v : Object.keys(v).length])), out.check);
