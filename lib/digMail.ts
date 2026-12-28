export type DigMail = { tickets: string[]; address: string; place: string; utility: string; high: boolean; body: string };

const DAY_MS = 86_400_000;
const OHIO_811 = "Ohio 811";
// An Ohio ticket starts with its year and day of the year: 2634205375 was called in on
// day 342 of 2026. That tells it apart from a phone number.
export function ticketsIn(text: string, sentAt: number) {
  const found = [...text.matchAll(/(?<!\d)(\d{2})(\d{3})\d{5}(?!\d)/g)].filter(([, yy, day]) => {
    const calledIn = Date.UTC(2000 + Number(yy), 0, Number(day));
    return Number(day) >= 1 && Number(day) <= 366 && sentAt - calledIn > -2 * DAY_MS && sentAt - calledIn < 60 * DAY_MS;
  });
  return [...new Set(found.map((m) => m[0]))];
}

// What a utility sent about a ticket. Keeps its own words: nothing here decides whether
// it's safe to dig.
export function readDigMail({ subject, plain, from, sentAt, pdfText = "" }: { subject: string; plain: string; from: string; sentAt: number; pdfText?: string }): DigMail {
  const body = plain.replace(/\r/g, "").replace(/\u00a0/g, " ").replace(/^[=*_\-\s]{6,}$/gm, "").replace(/\n{3,}/g, "\n\n").trim();
  const tickets = ticketsIn(`${subject}\n${body}`, sentAt);
  const line = (label: RegExp) => (body.match(label)?.[1] ?? "").replace(/\*/g, "").replace(/\s+(subdivision|lot|state|county|cross street \d)\s*:.*$/i, "").trim();
  const isUsic = /usic/i.test(`${subject} ${from}`);
  const isSummary = /centerlogix|ohio811|oups\.org/i.test(from);
  const named = (isSummary ? OHIO_811 : "") || subject.match(/-\s*(.+?)\s+response for 811/i)?.[1] || line(/message is from ([^\n]+?)\.?\s*$/im) || (/\bAT&T\b/i.test(body) ? "AT&T" : "") || (isUsic ? "USIC" : "");
  const out: DigMail = {
    tickets,
    address: tickets.length === 1 ? line(/^\s*(?:ticket |work |dig ?site )?address(?:\/street)?\s*:[ \t]*([^\n]+)/im) : "",
    place: tickets.length === 1 ? line(/\bplace\s*:[ \t]*([^\n]+)/i) : "",
    utility: named || from.replace(/<.*$/, "").replace(/"/g, "").trim(),
    high: /high[\s-]+(priority|profile)/i.test(`${subject}\n${body}\n${pdfText}`),
    body
  };
  // USIC only says anything in its PDF. With several tickets there's no telling which line is whose.
  if (isUsic && pdfText && tickets.length === 1) {
    const lines = pdfText.split("\n");
    out.address ||= (lines.map((l) => l.match(new RegExp(`^\\s*${tickets[0]}\\s+(\\d.*)$`))?.[1]).find(Boolean) ?? "").trim();
    const answers = lines.filter((l) => /\d{1,2}\/\d{1,2}\/\d{2,4}\s+\d{1,2}:\d{2}/.test(l));
    if (answers.length) out.body = answers.join("\n");
  }
  return out;
}

// Some came in before the app knew who this sender was.
export const senderName = (utility: string) => (/centerlogix/i.test(utility) ? OHIO_811 : utility);
