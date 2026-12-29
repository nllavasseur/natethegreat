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
    // Ohio 811 calls the job "Address/Street". Its plain "Address" is whoever called it in.
    address: tickets.length === 1 ? line(/\baddress\/street\s*:[ \t]*([^\n]+)/i) || (isSummary ? "" : line(/^\s*(?:ticket |work |dig ?site )?address\s*:[ \t]*([^\n]+)/im)) : "",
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

export type DigMember = { member: string; name: string; kind: string };
export type DigAnswer = DigMember & { code: string; at: string; status: string; says: string };

// The list at the bottom of Ohio 811's summary, like "- CGWP - COLUMBIA GAS (RECONN)
// 002 - GAS - 12/10/26 11:25:19 - Marked - Underground facilities...". isAll: false when
// there are more answers in it than could be read.
export function digAnswers(body: string): { list: DigAnswer[]; isAll: boolean } {
  const at = body.search(/^[\s*]*members[\s*:]*$/im);
  const flat = (at < 0 ? body : body.slice(at)).replace(/\*/g, "").replace(/\s+/g, " ");
  const answer = /-\s?([A-Z0-9]{2,10}) - ((?:(?!\s\d{3} - ).)+?) (\d{3}) - ([A-Z][A-Z ,/&]*?) - (?:(\d{1,2}\/\d{1,2}\/\d{2,4} \d{1,2}:\d{2}(?::\d{2})?) - )?([^-]+?) - (.+?)(?=\s-\s?[A-Z0-9]{2,10} - (?:(?!\s\d{3} - ).)+? \d{3} - [A-Z]|$)/g;
  const list = [...flat.matchAll(answer)].map((m) => ({ member: m[1], code: m[3], name: m[2].replace(/^[\s-]+|[\s-]+$/g, ""), kind: m[4], at: m[5] ?? "", status: m[6].trim(), says: m[7].trim() }));
  return { list, isAll: list.length === (flat.match(/\s\d{3} - [A-Z]/g) ?? []).length };
}

// Who Ohio 811 told about the dig, from its first email.
export function digMembers(body: string): DigMember[] {
  const at = body.search(/^[\s*]*members[\s*:]*$/im);
  if (at < 0) return [];
  const flat = body.slice(at).replace(/\*/g, "").replace(/\s+/g, " ");
  return [...flat.matchAll(/Code: ?([A-Z0-9]{2,10}) Name: ?(.+?) Type: ?([A-Z][A-Z ,/&]*)(?= |$)/g)].map((m) => ({ member: m[1], name: m[2].trim(), kind: m[3].trim() }));
}
const plainName = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");
export const notOnList = (told: DigMember[], answered: DigAnswer[]) =>
  told.filter((t) => !/^info only$/i.test(t.kind) && !answered.some((a) => a.member === t.member || plainName(a.name) === plainName(t.name)));

// From Ohio 811's emails, in Ohio time: when digging can start, and the last day to start by.
export function digDates(body: string) {
  const read = (label: string) => {
    const m = body.replace(/\*/g, "").match(new RegExp(`${label}\\s*:\\s*(\\d{1,2})/(\\d{1,2})/(\\d{2}) (\\d{2}:\\d{2})`, "i"));
    return m ? { day: `20${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`, time: m[4] } : null;
  };
  return { from: read("Work Date"), by: read("Start by Date") };
}

// Everything but "No Conflict" and "Marked" needs someone to read it.
export const needsLook = (a: DigAnswer) => !((a.code === "001" && /^no conflict$/i.test(a.status)) || (a.code === "002" && /^marked$/i.test(a.status)));
export const isInfoOnly = (a: DigAnswer) => /^info only$/i.test(a.kind);

// The notification for a new email. job: "" when it's waiting for someone to pick one.
export function digMessage(read: DigMail, job: string): { title: string; body: string } {
  const place = job || read.address || `ticket ${read.tickets[0]}`;
  const from = senderName(read.utility) || "A utility";
  if (read.high) return { title: `High priority line: ${place}`, body: `${from} sent a warning about this dig ticket. Read it before anyone digs.` };
  const { list, isAll } = from === OHIO_811 ? digAnswers(read.body) : { list: [], isAll: true };
  const look = list.filter((a) => needsLook(a) && !isInfoOnly(a)).length;
  const what = look
    ? `${look} ${look === 1 ? "answer needs" : "answers need"} a look before anyone digs.`
    : list.length
      ? isAll ? "Ohio 811 sent its list of answers. Tap to read it." : "Ohio 811 sent its list of answers, but the app couldn't read all of it. Read the email."
      : `${from} sent an email about this ticket. Tap to read it.`;
  return { title: `Dig ticket: ${place}`, body: job ? what : `${what} It needs a job picked.` };
}
