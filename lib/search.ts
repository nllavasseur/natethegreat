function normalize(text: unknown) {
  // iPhone keyboards type curly quotes; saved names mostly use straight ones.
  return String(text ?? "")
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

function hasWordStart(text: string, token: string) {
  for (let i = text.indexOf(token); i !== -1; i = text.indexOf(token, i + 1)) {
    if (i === 0 || !/[\p{L}\p{N}]/u.test(text[i - 1])) return true;
    // Each number in a size counts too: 6' finds 1x6x6'.
    // A whole size must match from its start, so 6x6 skips 1x6x6' boards.
    if (/^\d/.test(token) && !/\dx/.test(token) && /\dx$/.test(text.slice(0, i))) return true;
  }
  return false;
}

// 0: the text starts with the query. 1: a later word does. 2: every typed word
// starts some word. null: no match. Letters mid-word never match.
function matchRank(text: string, query: string) {
  if (text.startsWith(query)) return 0;
  if (hasWordStart(text, query)) return 1;
  return query.split(" ").every((token) => hasWordStart(text, token)) ? 2 : null;
}

// Fields go from most to least important; a match in an earlier one ranks first.
export function searchRank(query: string, fields: unknown[]): number | null {
  const q = normalize(query);
  if (!q) return 0;
  const texts = fields.map(normalize);
  for (const [i, text] of texts.entries()) {
    const rank = matchRank(text, q);
    if (rank !== null) return i * 3 + rank;
  }
  // Words typed across fields, such as a name and a street.
  return matchRank(texts.join(" "), q) === null ? null : texts.length * 3;
}

// Closest matches first; equal matches keep the order they came in.
export function searchItems<T>(items: T[], query: string, fieldsOf: (item: T) => unknown[]): T[] {
  return items
    .map((item) => ({ item, rank: searchRank(query, fieldsOf(item)) }))
    .filter((r): r is { item: T; rank: number } => r.rank !== null)
    .sort((a, b) => a.rank - b.rank)
    .map((r) => r.item);
}

function normalizeMaterial(text: unknown) {
  return normalize(text)
    .replace(/×/g, "x")
    // 6 x 6, 6" x 6" and 6x6 are the same size.
    .replace(/(\d)["']?\s*x\s*(?=\d)/g, "$1x")
    // Singular and plural find each other.
    .replace(/(\p{L}{3,})s(?!\p{L})/gu, "$1");
}

// Looser than searchItems, for price lists: word order, plurals and how a size is
// spaced don't matter, and words of 3+ letters match anywhere in the name.
export function searchMaterials<T>(items: T[], query: string, nameOf: (item: T) => unknown): T[] {
  const q = normalizeMaterial(query);
  if (!q) return items;
  const tokens = q.split(" ");
  return items
    .map((item) => {
      const name = normalizeMaterial(nameOf(item));
      const contains = tokens.every((t) => hasWordStart(name, t) || (/^\p{L}{3,}$/u.test(t) && name.includes(t)));
      return { item, rank: matchRank(name, q) ?? (contains ? 3 : null) };
    })
    .filter((r): r is { item: T; rank: number } => r.rank !== null)
    .sort((a, b) => a.rank - b.rank)
    .map((r) => r.item);
}
