// What gets pasted into Google Apps Script. Runs in one person's own Gmail.
export const digScript = (key: string, origin: string) => `// Sends dig ticket emails to the Vasseur app. Only sends emails with an Ohio dig ticket number in them.
const APP = "${origin}/api/dig-mail";
const KEY = "${key}";
const SEARCH = 'newer_than:30d -from:me {"811 ticket" "Excavator Notification" "Ticket No" "Ticket Number" "locate request" "OHIO811" from:oups.org from:ohio811.org from:usicllc.com}';

// Run this one once.
function start() {
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("checkForTickets").timeBased().everyMinutes(10).create();
  PropertiesService.getScriptProperties().deleteAllProperties();
  if (!send({}).ok) throw new Error("The app didn't accept the key. Get a new script from the app and paste it in again.");
  checkForTickets();
  console.log("Connected. Dig tickets will show up on their jobs.");
}

function checkForTickets() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  const began = Date.now();
  const props = PropertiesService.getScriptProperties();
  const done = JSON.parse(props.getProperty("done") || "[]");
  const finish = () => props.setProperty("done", JSON.stringify(done.slice(-400)));
  try {
    for (const thread of GmailApp.search(SEARCH, 0, 200)) {
      for (const m of thread.getMessages()) {
        // The rest are picked up next time.
        if (Date.now() - began > 4 * 60000) return;
        const sent = m.getDate();
        if (done.includes(m.getId()) || Date.now() - sent.getTime() > 31 * 86400000) continue;
        const plain = m.getPlainBody();
        if (!hasTicket(m.getSubject() + "\\n" + plain, sent)) continue;
        let room = 2800000;
        const pdfs = [];
        for (const a of m.getAttachments()) {
          if (!/pdf/i.test(a.getContentType() + a.getName()) || a.getSize() > room) continue;
          room -= a.getSize();
          pdfs.push({ name: a.getName(), data: Utilities.base64Encode(a.getBytes()) });
        }
        const res = send({ id: m.getId(), date: sent.toISOString(), from: m.getFrom(), subject: m.getSubject(), plain: plain.slice(0, 50000), pdfs });
        // Anything that didn't go through is tried again next time.
        if (res.ok) done.push(m.getId());
      }
    }
  } finally {
    finish();
  }
  // Lets the app show that this is still running.
  send({});
}

// They start with the year and the day of the year, like 26342 for December 8, 2026.
function hasTicket(text, sent) {
  return (text.match(/\\d+/g) || []).some((n) => {
    if (n.length !== 10) return false;
    const day = Number(n.slice(2, 5));
    const age = sent.getTime() - Date.UTC(2000 + Number(n.slice(0, 2)), 0, day);
    return day >= 1 && day <= 366 && age > -2 * 86400000 && age < 60 * 86400000;
  });
}

function send(data) {
  try {
    const res = UrlFetchApp.fetch(APP, { method: "post", contentType: "application/json", payload: JSON.stringify({ key: KEY, ...data }), muteHttpExceptions: true });
    return JSON.parse(res.getContentText());
  } catch (e) {
    return { ok: false };
  }
}
`;
