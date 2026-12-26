export type LeadFields = { name: string; phone: string; email: string; address: string; contact_by: string; services: string; message: string; score: string };

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", hellip: "…", ndash: "–", mdash: "—" };
const decode = (s: string) =>
  s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (all, e: string) => {
    if (e[0] !== "#") return ENTITIES[e.toLowerCase()] ?? all;
    const code = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all;
  });

function htmlToText(html: string) {
  return decode(
    html
      .replace(/<(style|script|head)\b[\s\S]*?<\/\1>/gi, " ")
      .replace(/\s+/g, " ")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/?(p|div|li|ul|ol|tr|table|h\d)\b[^>]*>/gi, "\n")
      .replace(/<[^>]*>/g, "")
  )
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]*\n[ \t]*/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const LABELS: Array<[keyof LeadFields | "", RegExp]> = [
  ["name", /^(full |your )?name$/],
  ["phone", /^(phone|phone number|telephone|cell|mobile)$/],
  ["email", /^(email|e-mail|email address)$/],
  ["contact_by", /^preferred (method of contact|contact method)$/],
  ["services", /^services?( needed| requested)?$/],
  ["address", /^(street |project |property |home )?address$/],
  ["message", /^(message|comments?|questions?|details)$/],
  ["score", /^lead score$/],
  // Hibu's own, not worth keeping.
  ["", /^(title|date\/time)$/]
];
const labelOf = (raw: string) => {
  const label = raw.replace(/[*•\-\s]+/g, " ").trim().toLowerCase();
  return LABELS.find(([, re]) => re.test(label));
};
const FOOTER = /^(reply directly|reply\b.*sender|website form fills|see your lead|too many notifications|more:|acct#)/i;

// Hibu lists the form as "Label: answer" lines. Anything it can't place is kept
// with the message, so nothing a customer wrote is lost.
export function parseHibuLead({ html, plain }: { html?: string; plain?: string }): LeadFields {
  const text = html?.trim() ? htmlToText(html) : String(plain ?? "").replace(/\r/g, "").trim();
  const out: LeadFields = { name: "", phone: "", email: "", address: "", contact_by: "", services: "", message: "", score: "" };
  const extra: string[] = [];
  const start = text.search(/new hibu lead/i);
  let current: keyof LeadFields | "" | null = null;
  let isMessage = false;
  for (const line of text.slice(Math.max(0, start)).split("\n").slice(start < 0 ? 0 : 1)) {
    if (FOOTER.test(line.trim())) break;
    // The message can have colons of its own, so only a known label ends it.
    const m = line.match(/^[\s•*-]*([^:]{1,60}?)[\s*]*:[\s*]*(.*)$/);
    const known = m && labelOf(m[1]);
    if (m && known) {
      current = known[0];
      isMessage = current === "message";
      if (current) out[current] = [out[current], m[2].trim()].filter(Boolean).join(", ");
    } else if (m && !isMessage && m[2].trim()) {
      current = null;
      extra.push(`${m[1].replace(/[*•]/g, "").trim()}: ${m[2].trim()}`);
    } else if (current && (line.trim() || isMessage)) {
      out[current] += (isMessage ? "\n" : " ") + line.trim();
    }
  }
  for (const k of Object.keys(out) as Array<keyof LeadFields>) out[k] = out[k].trim();
  out.email = out.email.replace(/^mailto:/i, "").replace(/\s*<.*$/, "");
  if (extra.length) out.message = [out.message, extra.join("\n")].filter(Boolean).join("\n\n");
  // Couldn't make sense of it: keep the whole email.
  if (!out.name && !out.phone && !out.email) out.message = text.slice(0, 6000);
  return out;
}
