export type Customer = { name: string; phone: string; address: string };

// Just the letters and numbers, so O'Neil and oneil are the same.
export const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
// Without a leading 1. Too short to be a number doesn't count.
export const phoneOf = (s: string) => {
  const digits = s.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  return digits.length >= 7 ? digits : "";
};

// The same phone, or the same name unless the phone and address both say it's someone else.
export function isSameCustomer(a: Customer, b: Customer) {
  const [phoneA, phoneB] = [phoneOf(a.phone), phoneOf(b.phone)];
  if (phoneA && phoneA === phoneB) return true;
  if (!plain(a.name) || plain(a.name) !== plain(b.name)) return false;
  const [placeA, placeB] = [plain(a.address), plain(b.address)];
  return !(phoneA && phoneB && placeA && placeB && placeA !== placeB);
}

// For finding them in the database: the same letters or digits in order, whatever's between them.
const inOrder = (s: string) => `%${[...s].join("%")}%`;
export const looksFor = (who: Customer) => ({ name: plain(who.name) ? inOrder(plain(who.name)) : "", phone: phoneOf(who.phone) ? inOrder(phoneOf(who.phone)) : "" });
