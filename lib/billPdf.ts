import { billParts, dayOn, fenceFacts, INCLUDED, leftAfter, longDay, THANKS, whenDue, ZELLE, type Bill } from "@/lib/bill";
import { jpegDataUrlToLetterPdfBytes } from "@/lib/contractDoc";
import { money } from "@/lib/money";
import { dueNow, owedOn, PAYMENT_KINDS, type BillKind } from "@/lib/payments";
import { NATHAN } from "@/lib/salesperson";
import { supabase } from "@/lib/supabaseClient";

const W = 816;
const H = 1056;
const PAD = 40;
const INNER = W - PAD * 2;
const DPR = 2.5;
const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';
const [GREEN, BROWN, RED, LIGHT, MID, TEXT] = ["#244B2A", "#8A5A2B", "#A52B2B", "#F4F4F4", "#E6E6E6", "#111111"];

export async function loadLogo() {
  const img = new Image();
  img.src = "/IMG_3454.JPG";
  await img.decode();
  return img;
}

// The page as one sheet, the way the contract's PDF is made.
function draw(bill: Bill, kind: BillKind, mark: HTMLImageElement | null) {
  const isReceipt = kind === "receipt";
  const title = isReceipt ? "Receipt" : "Invoice";
  const paid = bill.payments.reduce((n, p) => n + Number(p.amount), 0);
  const owed = owedOn({ ...bill, paid });
  const due = dueNow({ ...bill, paid });
  const parts = billParts(bill);
  const sheet = document.createElement("canvas");
  // Room for a long list of payments, shrunk to one page after.
  const tall = 2000 + bill.payments.length * 60;
  sheet.width = W * DPR;
  sheet.height = tall * DPR;
  const c = sheet.getContext("2d")!;
  c.scale(DPR, DPR);
  c.fillStyle = "#fff";
  c.fillRect(0, 0, W, tall);
  c.textBaseline = "top";
  let y = PAD;
  const font = (size: number, weight = 400) => (c.font = `${weight} ${size}px ${FONT}`);
  const text = (s: string, x: number, at: number, align: CanvasTextAlign = "left", color = TEXT) => {
    c.textAlign = align;
    c.fillStyle = color;
    c.fillText(s, x, at);
  };
  const wrap = (s: string, room: number) => {
    const lines = [""];
    for (const word of s.split(/\s+/)) {
      const next = `${lines.at(-1)} ${word}`.trim();
      if (!lines.at(-1) || c.measureText(next).width <= room) lines[lines.length - 1] = next;
      else lines.push(word);
    }
    return lines;
  };
  const bar = (color: string, left: string, right = "", x = PAD, w = INNER) => {
    c.fillStyle = color;
    c.fillRect(x, y, w, 28);
    font(15, 900);
    if (left) text(left, x + 12, y + 7, "left", "#fff");
    if (right) text(right, x + w - 12, y + 7, "right", "#fff");
    y += 28;
  };
  const box = (high: number, isAlt: boolean) => {
    if (isAlt) {
      c.fillStyle = LIGHT;
      c.fillRect(PAD, y, INNER, high);
    }
    c.strokeStyle = MID;
    c.strokeRect(PAD + 0.5, y + 0.5, INNER - 1, high - 1);
  };
  // A bold label, then the rest, centered together.
  const pair = (label: string, value: string, size = 14) => {
    font(size, 800);
    const l = c.measureText(`${label} `).width;
    font(size);
    const x = (W - l - c.measureText(value).width) / 2;
    text(value, x + l, y);
    font(size, 800);
    text(label, x, y);
    y += size * 1.4;
  };

  if (mark) c.drawImage(mark, PAD, y, (mark.naturalWidth / mark.naturalHeight) * 124, 124);
  let at = y;
  [NATHAN.salespersonName, ...NATHAN.addressLines, NATHAN.email, NATHAN.phone].forEach((line, i) => {
    font(13, i ? 400 : 800);
    text(line, W - PAD, at, "right");
    at += 18;
  });
  y += 128;
  font(34, 900);
  text(title, W / 2, y, "center");
  y += 42;
  c.fillStyle = "rgba(0,0,0,.6)";
  c.fillRect(PAD, y, INNER, 2);
  y += 10;
  const last = bill.payments.at(-1);
  pair(`${title} number:`, String(bill.number));
  if (!isReceipt) pair("Balance as of:", longDay(new Date()));
  else if (last) pair("Last payment:", dayOn(last.paid_on));
  pair(isReceipt ? "Received from:" : "Invoice for:", bill.name);
  font(14);
  text(bill.address, W / 2, y, "center");
  y += 28;
  c.fillStyle = BROWN;
  c.fillRect(PAD, y, INNER, 28);
  font(15, 900);
  text((bill.style || "Fence installation").replace(/\b[a-z]/g, (x) => x.toUpperCase()), W / 2, y + 7, "center", "#fff");
  y += 40;

  const facts = fenceFacts(bill, isReceipt || !parts);
  if (facts.length) bar(GREEN, "Your Fence");
  facts.forEach(([label, value], i) => {
    font(14);
    const lines = wrap(value, INNER - 220);
    const high = lines.length * 19 + 10;
    box(high, i % 2 === 1);
    lines.forEach((l, n) => text(l, W - PAD - 12, y + 6 + n * 19, "right"));
    font(14, 700);
    text(label, PAD + 12, y + 6);
    y += high;
  });
  y += 14;

  const item = (name: string, about: string, value: string, i: number) => {
    font(13);
    const lines = wrap(about, INNER - 190);
    const high = 32 + lines.length * 18;
    box(high, i % 2 === 1);
    lines.forEach((l, n) => text(l, PAD + 12, y + 28 + n * 18));
    font(15, 700);
    text(name, PAD + 12, y + 8);
    text(value, W - PAD - 12, y + 8, "right");
    y += high;
  };
  const total = (label: string, value: number) => {
    y += 8;
    bar(BROWN, label, money(value), W - PAD - 300, 300);
  };
  if (!isReceipt) {
    bar(GREEN, "Work", "Price");
    (parts ?? [{ name: "Fence installation", about: bill.address, amount: Number(bill.price) }]).forEach((p, i) => item(p.name, p.about, money(p.amount), i));
    total("Total Price", Number(bill.price));
    y += 14;
  }
  if (bill.payments.length) {
    bar(GREEN, "Payments Received", "Amount");
    const left = leftAfter(bill);
    bill.payments.forEach((p, i) => item(PAYMENT_KINDS[p.kind], [[dayOn(p.paid_on), p.method].filter(Boolean).join(", "), left[i] ? `${money(left[i])} left after this` : "Paid in full with this one"].join(". "), money(Number(p.amount)), i));
    total("Total Paid", paid);
  }
  y += 20;

  if (isReceipt) pair("Total price:", money(Number(bill.price)), 15);
  if (!owed) {
    font(32, 900);
    text("Paid in Full", W / 2, y + 2, "center", RED);
    y += 48;
  } else {
    const w = whenDue(bill, isReceipt, owed, due);
    font(18, 900);
    text(w.label, W / 2, y + 2, "center", RED);
    y += 26;
    if (w.amount) {
      font(28, 900);
      text(money(w.amount), W / 2, y, "center");
      y += 38;
    }
    if (w.note) {
      font(14);
      text(w.note, W / 2, y, "center");
      y += 24;
    }
  }
  const coming = Number(bill.coming) || 0;
  if (!isReceipt && coming) {
    font(15, 800);
    text(`${money(coming)} is on its way from your bank. Nothing else to do.`, W / 2, y + 6, "center");
    y += 32;
  } else if (!isReceipt && due) {
    y += 8;
    bar(GREEN, "How to Pay");
    box(66, false);
    font(14);
    text(`Zelle: send ${money(due)} to our tag, ${ZELLE}. Put "Invoice ${bill.number}" in the memo.`, PAD + 12, y + 12);
    text("Check: make it payable to Vasseur Fencing.", PAD + 12, y + 36);
    y += 72;
  }
  y += 6;
  c.fillStyle = "#000";
  c.fillRect(PAD, y, INNER, 1);
  y += 9;
  font(13);
  for (const l of wrap(`Included: ${INCLUDED}`, INNER)) {
    text(l, PAD, y);
    y += 18;
  }
  y += 10;
  c.fillStyle = BROWN;
  c.fillRect(PAD, y, INNER, 50);
  font(15, 800);
  text(THANKS, W / 2, y + 8, "center", "#fff");
  font(14);
  text(`Questions? Call or text ${NATHAN.phone}.`, W / 2, y + 28, "center", "#fff");
  y += 50;

  const page = document.createElement("canvas");
  page.width = W * DPR;
  page.height = H * DPR;
  const p = page.getContext("2d")!;
  p.fillStyle = "#fff";
  p.fillRect(0, 0, page.width, page.height);
  const fit = Math.min(1, H / (y + PAD));
  p.drawImage(sheet, 0, 0, sheet.width, (y + PAD) * DPR, ((W - W * fit) / 2) * DPR, 0, W * fit * DPR, (y + PAD) * fit * DPR);
  const jpeg = page.toDataURL("image/jpeg", 0.92);
  const size: [number, number] = [page.width, page.height];
  // Phones run out of room for canvases that are left around.
  sheet.width = sheet.height = page.width = page.height = 0;
  return { jpeg, size };
}

export async function billPdf(bill: Bill, kind: BillKind): Promise<File> {
  const { jpeg, size } = draw(bill, kind, await loadLogo().catch(() => null));
  const title = `Vasseur Fencing ${kind} ${bill.number}, ${bill.name}`.replace(/[\\/:*?"<>|]+/g, "-").trim();
  return new File([jpegDataUrlToLetterPdfBytes(jpeg, size[0], size[1], title).slice().buffer as ArrayBuffer], `${title}.pdf`, { type: "application/pdf" });
}

// link: the job's own invoice link, so it has the same numbers as the receipt page.
export async function receiptPdf(link: string): Promise<File> {
  const { data, error } = await supabase.rpc("vf_open_invoice", { p_token: link.split("/").pop() });
  if (error || !data) throw error ?? new Error("no_receipt");
  return billPdf(data as Bill, "receipt");
}
