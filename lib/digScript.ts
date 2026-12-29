// What gets pasted into Google Apps Script. Runs in one person's own Gmail.
export const digScript = (key: string, origin: string) => `// Sends dig ticket and warranty emails to the Vasseur app. Only sends emails with an Ohio dig ticket
// number in them, or with "warranty" in the subject.
const APP = "${origin}/api/dig-mail";
const KEY = "${key}";
const SEARCH = 'newer_than:30d -from:me {"811 ticket" "Excavator Notification" "Ticket No" "Ticket Number" "locate request" "OHIO811" from:oups.org from:ohio811.org from:usicllc.com}';
const WARRANTY_APP = "${origin}/api/warranty-mail";
// Photos are sent in pieces this long.
const PIECE = 2800000;
const WARRANTY_SEARCH = "newer_than:30d subject:warranty -category:promotions -category:social";

// Run this one once.
function start() {
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("checkForTickets").timeBased().everyMinutes(10).create();
  PropertiesService.getScriptProperties().deleteAllProperties();
  if (!send({}).ok || !send({}, WARRANTY_APP).ok) throw new Error("The app didn't accept the key. Get a new script from the app and paste it in again.");
  checkForTickets();
  console.log("Connected. Dig tickets and warranty requests will show up on their jobs.");
}

function checkForTickets() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    checkForWarranty();
  } catch (e) {
    console.error(e);
  }
  const began = Date.now();
  const props = PropertiesService.getScriptProperties();
  const done = JSON.parse(props.getProperty("done") || "[]");
  const finish = () => props.setProperty("done", JSON.stringify(done.slice(-400)));
  try {
    for (const thread of GmailApp.search(SEARCH, 0, 200)) {
      for (const m of thread.getMessages()) {
        // The rest are picked up next time.
        if (Date.now() - began > 3 * 60000) return;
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

function checkForWarranty() {
  const began = Date.now();
  const props = PropertiesService.getScriptProperties();
  const done = JSON.parse(props.getProperty("doneWarranty") || "[]");
  try {
    for (const thread of GmailApp.search(WARRANTY_SEARCH, 0, 50)) {
      for (const m of thread.getMessages()) {
        // The rest are picked up next time.
        if (Date.now() - began > 90000) return;
        const sent = m.getDate();
        if (done.includes(m.getId()) || Date.now() - sent.getTime() > 31 * 86400000 || /@vasseurfencing\\.com/i.test(m.getFrom())) continue;
        const id = m.getHeader("Message-ID") || m.getId();
        const first = ((m.getHeader("References") || m.getHeader("In-Reply-To") || "").match(/<[^>]+>/) || [id])[0];
        const files = [];
        let leftOut = 0;
        for (const a of m.getAttachments()) {
          const type = a.getContentType() || "";
          const isPhoto = /^image\\//i.test(type);
          // Little pictures are logos in someone's signature.
          if (isPhoto && a.getSize() < 15000) continue;
          if ((isPhoto || /pdf/i.test(type + a.getName())) && a.getSize() < 12000000 && files.length < 10) files.push(a);
          else leftOut++;
        }
        const pieces = (a) => Math.ceil(Math.ceil(a.getSize() / 3) * 4 / PIECE);
        let ok = send({ id: id, thread: first, date: sent.toISOString(), from: m.getFrom(), subject: m.getSubject(), plain: m.getPlainBody().slice(0, 50000), leftOut: leftOut,
          files: files.map((a, n) => ({ n: n, name: a.getName(), type: a.getContentType(), parts: pieces(a) })) }, WARRANTY_APP).ok;
        for (let n = 0; ok && n < files.length; n++) {
          const data = Utilities.base64Encode(files[n].getBytes());
          for (let part = 0; ok && part * PIECE < data.length; part++) ok = send({ id: id, file: n, part: part, data: data.slice(part * PIECE, (part + 1) * PIECE) }, WARRANTY_APP).ok;
        }
        // Anything that didn't go through is tried again next time.
        if (ok) done.push(m.getId());
      }
    }
  } finally {
    props.setProperty("doneWarranty", JSON.stringify(done.slice(-300)));
  }
  // Lets the app show that this is still running.
  send({}, WARRANTY_APP);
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

function send(data, to) {
  try {
    const res = UrlFetchApp.fetch(to || APP, { method: "post", contentType: "application/json", payload: JSON.stringify({ key: KEY, ...data }), muteHttpExceptions: true });
    return JSON.parse(res.getContentText());
  } catch (e) {
    return { ok: false };
  }
}
`;
