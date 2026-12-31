"use client";

import React from "react";
import { createPortal } from "react-dom";
import { PrimaryButton, SecondaryButton } from "@/components/ui";

// save: false when it didn't. then: what to do once it's saved, or when they'd rather not.
export default function SavePrompt({ title, note, saveLabel, skipLabel, save, then, onStay }: { title: string; note: string; saveLabel: string; skipLabel: string; save: () => Promise<boolean>; then: () => void; onStay: () => void }) {
  const [saving, setSaving] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  return createPortal(
    <div className="vf-sharp fixed inset-0 z-[90] grid place-items-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-label="Save your changes" data-no-swipe="true">
      <div className="w-full max-w-[420px] rounded-3xl border border-[rgba(255,255,255,.3)] bg-[rgb(38,50,34)] p-4">
        <div className="text-lg font-black">{title}</div>
        <div className="mt-1 break-words text-[14px]">{note}</div>
        {failed ? <div role="alert" className="mt-2 text-[14px] font-extrabold text-[rgb(255,214,10)]">That didn&apos;t save. Photos may still be loading, so give it a moment and try again.</div> : null}
        <div className="mt-4 grid gap-2">
          <PrimaryButton
            className="min-h-12"
            disabled={saving}
            onClick={() => {
              setSaving(true);
              setFailed(false);
              void save().then((isSaved) => {
                setSaving(false);
                if (isSaved) then();
                else setFailed(true);
              });
            }}
          >
            {saving ? "Saving…" : saveLabel}
          </PrimaryButton>
          <SecondaryButton className="min-h-12" disabled={saving} onClick={then}>{skipLabel}</SecondaryButton>
          <SecondaryButton className="min-h-12" disabled={saving} onClick={onStay}>Stay here</SecondaryButton>
        </div>
      </div>
    </div>,
    document.body
  );
}
