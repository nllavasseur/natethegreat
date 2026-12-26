// What gets pasted into Google Apps Script. Runs in the office's own Gmail.
export const leadScript = (key: string, origin: string) => `// Sends new Hibu website leads to the Vasseur app. Only reads emails from Hibu.
const APP = "${origin}/api/hibu-lead";
const KEY = "${key}";

// Run this one once.
function start() {
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("checkForLeads").timeBased().everyMinutes(1).create();
  PropertiesService.getScriptProperties().deleteAllProperties();
  const res = send({});
  if (!res.ok) throw new Error("The app didn't accept the key. Get a new script from the app and paste it in again.");
  checkForLeads();
  console.log("Connected. New leads will show up in your app.");
}

function checkForLeads() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  const props = PropertiesService.getScriptProperties();
  const done = JSON.parse(props.getProperty("done") || "[]");
  for (const thread of GmailApp.search('from:hibu "New Hibu Lead" newer_than:7d', 0, 50)) {
    for (const m of thread.getMessages()) {
      if (done.includes(m.getId()) || !/hibu/i.test(m.getFrom()) || !/New Hibu Lead/i.test(m.getPlainBody())) continue;
      if (Date.now() - m.getDate().getTime() > 7 * 86400000) continue;
      const res = send({ id: m.getId(), date: m.getDate().toISOString(), html: m.getBody().slice(0, 400000), plain: m.getPlainBody().slice(0, 50000) });
      // Anything that didn't go through is tried again next time.
      if (res.ok) done.push(m.getId());
    }
  }
  props.setProperty("done", JSON.stringify(done.slice(-200)));
  // Lets the app show that this is still running.
  if (Date.now() - Number(props.getProperty("seen") || 0) > 15 * 60000 && send({}).ok) props.setProperty("seen", String(Date.now()));
}

function send(data) {
  const res = UrlFetchApp.fetch(APP, { method: "post", contentType: "application/json", payload: JSON.stringify({ key: KEY, ...data }), muteHttpExceptions: true });
  try {
    return JSON.parse(res.getContentText());
  } catch (e) {
    return { ok: false };
  }
}
`;
