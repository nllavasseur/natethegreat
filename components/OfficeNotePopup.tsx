"use client";

import React from "react";
import NotePopup from "@/components/NotePopup";
import { fetchCrewNotes, isFor, markRead, NOTES_CHANGED, notesChanged, pendingReads, sendReads, type CrewNote } from "@/lib/crewNotes";
import { toKey } from "@/lib/schedule";
import { readSavedMe } from "@/lib/staff";

const CHECK_MS = 20_000;
// Your own note comes back as a reminder, but not on the day you write it.
const wroteAhead = (n: CrewNote) => Boolean(n.day) && toKey(new Date(n.created_at)) < n.day!;

// Notes for the office pop up on whichever page is open, but not on top of
// something you're in the middle of.
export default function OfficeNotePopup() {
  const [unread, setUnread] = React.useState<CrewNote[]>([]);
  const [free, setFree] = React.useState(true);

  React.useEffect(() => {
    let stopped = false;
    const load = async () => {
      const me = readSavedMe();
      if (document.visibilityState !== "visible" || me?.role !== "office" || !me.id) return;
      await sendReads();
      const res = await fetchCrewNotes();
      if (stopped || !res) return;
      const read = new Set([...Object.keys(pendingReads()), ...res.reads.filter((r) => r.user_id === me.id).map((r) => r.note_id)]);
      const today = toKey(new Date());
      setUnread(res.notes.filter((n) => isFor(n, me) && !n.done_at && !read.has(n.id) && (!n.day || n.day === today) && (n.posted_by !== me.id || wroteAhead(n))).reverse());
    };
    const onLoad = () => void load();
    const onPush = (e: MessageEvent) => e.data === "vf-new-note" && onLoad();
    const first = window.setTimeout(onLoad, 1500);
    const poll = window.setInterval(onLoad, CHECK_MS);
    window.addEventListener(NOTES_CHANGED, onLoad);
    document.addEventListener("visibilitychange", onLoad);
    navigator.serviceWorker?.addEventListener("message", onPush);
    return () => {
      stopped = true;
      window.clearTimeout(first);
      window.clearInterval(poll);
      window.removeEventListener(NOTES_CHANGED, onLoad);
      document.removeEventListener("visibilitychange", onLoad);
      navigator.serviceWorker?.removeEventListener("message", onPush);
    };
  }, []);

  React.useEffect(() => {
    if (!unread.length) return;
    const look = () => setFree(!document.querySelector("[role=dialog]") && !document.activeElement?.matches("input, textarea, select"));
    const first = window.setTimeout(look, 0);
    const poll = window.setInterval(look, 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(poll);
    };
  }, [unread.length]);

  const note = unread[0];
  if (!note || !free) return null;
  return (
    <NotePopup
      key={note.id}
      note={note}
      title={note.day ? "Today's note" : `Note from ${note.posted_by_name}`}
      left={unread.length - 1}
      onRead={() => {
        markRead(note.id);
        setUnread((prev) => prev.slice(1));
        void sendReads().then(notesChanged);
      }}
    />
  );
}
