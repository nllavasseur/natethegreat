"use client";

import React from "react";
import { createPortal } from "react-dom";
import { PrimaryButton, SecondaryButton } from "@/components/ui";

// One question, with a button for each answer. Each says what it does, and the last one backs out.
function Ask({ title, note, children }: React.PropsWithChildren<{ title: string; note: string }>) {
  return createPortal(
    <div className="vf-sharp fixed inset-0 z-[90] grid place-items-center bg-black/70 p-4" role="alertdialog" aria-modal="true" aria-label={title} data-no-swipe="true">
      <div className="w-full max-w-[420px] rounded-3xl border border-[rgba(255,255,255,.3)] bg-[rgb(38,50,34)] p-4">
        <div className="text-lg font-black">{title}</div>
        <div className="mt-1 break-words text-[14px]">{note}</div>
        <div className="mt-4 grid gap-2">{children}</div>
      </div>
    </div>,
    document.body
  );
}

// Save and Reset along the bottom of every Details page. save: false when it didn't.
// undo: back to how it was when Details opened. Missing when nothing's been changed.
// usual: back to how the style comes. Missing when it doesn't come any one way.
export default function DetailsBar({ name, style, isSold, save, onSaved, undo, usual }: { name: string; style: string; isSold: boolean; save: () => Promise<boolean>; onSaved: () => void; undo?: () => void; usual?: () => void }) {
  const [asking, setAsking] = React.useState<"" | "save" | "reset">("");
  const [isSaving, setIsSaving] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const pick = (act: () => void) => () => {
    setAsking("");
    act();
  };
  const open = (which: "save" | "reset") => () => {
    setFailed(false);
    setAsking(which);
  };
  return (
    <div className="-mx-4 mt-3 grid shrink-0 grid-cols-2 gap-3 border-t border-[rgba(255,255,255,.2)] px-4 pt-3">
      <SecondaryButton data-no-swipe="true" className="min-h-12 !text-[15px] disabled:opacity-50" disabled={!undo && !usual} onClick={open("reset")}>Reset</SecondaryButton>
      <PrimaryButton data-no-swipe="true" className="min-h-12 !text-[15px]" onClick={open("save")}>Save</PrimaryButton>
      {asking === "save" ? (
        <Ask title="Save this estimate?" note={`This saves ${name} with these details and closes them.${isSold ? " This job is sold, so saving can change what they owe." : ""}`}>
          {failed ? <div role="alert" className="text-[14px] font-extrabold text-[rgb(255,214,10)]">That didn&apos;t save. Photos may still be loading, so give it a moment and try again.</div> : null}
          <PrimaryButton
            className="min-h-12"
            disabled={isSaving}
            onClick={() => {
              setIsSaving(true);
              setFailed(false);
              void save().then((isSaved) => {
                setIsSaving(false);
                if (!isSaved) return setFailed(true);
                setAsking("");
                onSaved();
              });
            }}
          >
            {isSaving ? "Saving…" : "Yes, save"}
          </PrimaryButton>
          <SecondaryButton className="min-h-12" disabled={isSaving} onClick={() => setAsking("")}>Keep editing</SecondaryButton>
        </Ask>
      ) : asking === "reset" ? (
        <Ask title="Reset these details?" note="Nothing is saved until you tap Save.">
          {undo ? <PrimaryButton className="min-h-12" onClick={pick(undo)}>Undo what I just changed</PrimaryButton> : null}
          {usual ? <SecondaryButton className="min-h-12" onClick={pick(usual)}>Start over with the usual {style} settings</SecondaryButton> : null}
          <SecondaryButton className="min-h-12" onClick={() => setAsking("")}>Keep editing</SecondaryButton>
        </Ask>
      ) : null}
    </div>
  );
}
