"use client";

import React from "react";
import NotePopup from "@/components/NotePopup";
import { fetchCrewNotes, markRead, NOTES_CHANGED, notesChanged, sendReads, unreadNotes, type CrewNote } from "@/lib/crewNotes";
import { askedFor } from "@/lib/openFrom";
import { readSavedMe } from "@/lib/staff";

const CHECK_MS = 20_000;

// Notes for the office pop up on whichever page is open, but not on top of
// something you're in the middle of.
export default function OfficeNotePopup({ onCount }: { onCount: (unread: number) => void }) {
  const [unread, setUnread] = React.useState<CrewNote[]>([]);
  const [free, setFree] = React.useState(true);
  const [asked] = React.useState(() => askedFor("note"));

  React.useEffect(() => {
    let stopped = false;
    const load = async () => {
      const me = readSavedMe();
      if (document.visibilityState !== "visible" || me?.role !== "office" || !me.id) return;
      await sendReads();
      const res = await fetchCrewNotes();
      if (stopped || !res) return;
      const list = unreadNotes(res.notes, res.reads, me).reverse();
      // The one whose notification was tapped comes first.
      setUnread([...list.filter((n) => n.id === asked), ...list.filter((n) => n.id !== asked)]);
      onCount(list.length);
    };
    const onLoad = () => void load();
    const onPush = (e: MessageEvent) => e.data === "vf-new-note" && onLoad();
    const first = window.setTimeout(onLoad, 300);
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
  }, [asked, onCount]);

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
        onCount(unread.length - 1);
        void sendReads().then(notesChanged);
      }}
    />
  );
}
