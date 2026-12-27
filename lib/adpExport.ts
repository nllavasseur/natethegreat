import { byDay, dayOf, shiftDay, unpaidDrives, type TimeEntry, type TimeSettings } from "@/lib/timeMath";

// The file ADP RUN's Time Sheet Import takes: a version row, a title row, then a row
// for each person and earnings code. Layout from ADP's guide, GTSG V0418A.
export type AdpSettings = { company_code: string; regular_code: string; overtime_code: string };
export const DEFAULT_ADP: AdpSettings = { company_code: "", regular_code: "REG", overtime_code: "OVT" };
export type PayPerson = { id: string; name: string; adpId: string };
export type PayLine = PayPerson & { regular: number; overtime: number };

const TITLES = ["IID", "Pay Frequency", "Pay Period Start", "Pay Period End", "Employee Id", "Earnings Code", "Pay Hours", "Dollars", "Separate Check", "Worked In Dept", "Rate Code"];
const isCode = (s: string) => /^[A-Za-z0-9_-]+$/.test(s);
const adpDate = (day: string) => `${day.slice(5, 7)}/${day.slice(8, 10)}/${day.slice(0, 4)}`;

// Anything that touches the week, so a shift past midnight isn't missed.
export const entriesIn = (entries: TimeEntry[], first: string, last: string) =>
  entries.filter((e) => dayOf(e.in_at) <= last && dayOf(e.out_at ?? Date.now()) >= first);

export function payLines(entries: TimeEntry[], people: PayPerson[], first: string, settings: TimeSettings): PayLine[] {
  const days = [...Array(7).keys()].map((i) => shiftDay(first, i));
  const unpaid = unpaidDrives(entries, settings.drive_paid);
  return people.flatMap((p) => {
    const worked = byDay(entries.filter((e) => e.user_id === p.id && !unpaid.has(e.id)), Date.now());
    const hundredths = Math.round(days.reduce((n, d) => n + (worked.get(d) ?? 0), 0) / 36_000);
    const regular = Math.min(hundredths, Math.round(settings.overtime_after * 100));
    return hundredths ? [{ ...p, regular: regular / 100, overtime: (hundredths - regular) / 100 }] : [];
  });
}

// Why it can't be made yet, in the order to fix them. hours: the week itself isn't
// final, which matters for typing them in too. file: only the import needs these.
export function exportProblems({ entries, lines, last, today, settings, adp }: { entries: TimeEntry[]; lines: PayLine[]; last: string; today: string; settings: TimeSettings; adp: AdpSettings }) {
  const names = (list: Array<{ name: string }>) => [...new Set(list.map((x) => x.name))].join(", ");
  const open = entries.filter((e) => !e.out_at);
  const waiting = entries.filter((e) => e.out_at && !e.approved_at);
  const noId = lines.filter((l) => !isCode(l.adpId));
  const shared = lines.filter((l) => isCode(l.adpId) && lines.some((o) => o.id !== l.id && o.adpId === l.adpId));
  const hours = [
    last >= today ? "This week isn't over yet." : "",
    open.length ? `Still clocked in: ${names(open)}.` : "",
    waiting.length ? `Hours to approve: ${names(waiting)}.` : ""
  ];
  const file = [
    settings.pay_frequency !== "weekly" ? "The file is only set up for weekly pay." : "",
    !isCode(adp.company_code) ? "Add your ADP company code in Payroll setup." : "",
    !isCode(adp.regular_code) || !isCode(adp.overtime_code) ? "Check the earnings codes in Payroll setup." : "",
    noId.length ? `No ADP employee ID: ${names(noId)}.` : "",
    shared.length ? `Same ADP employee ID: ${names(shared)}.` : "",
    !lines.length ? "No paid hours this week." : ""
  ];
  return { hours: hours.filter(Boolean), file: file.filter(Boolean) };
}

export function adpFile(lines: PayLine[], first: string, last: string, adp: AdpSettings) {
  const row = (l: PayLine, code: string, hours: number) => [adp.company_code, "W", adpDate(first), adpDate(last), l.adpId, code, hours.toFixed(2), "", "0", "", "BASE"];
  const rows = lines.flatMap((l) => [...(l.regular ? [row(l, adp.regular_code, l.regular)] : []), ...(l.overtime ? [row(l, adp.overtime_code, l.overtime)] : [])]);
  return {
    name: `Weekly-${adpDate(first).replace(/\//g, "")}-${adpDate(last).replace(/\//g, "")}.csv`,
    text: ["##GENERIC## V1.0", ...[TITLES, ...rows].map((r) => r.join(","))].join("\r\n") + "\r\n"
  };
}
