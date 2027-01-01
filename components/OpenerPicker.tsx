"use client";

import { Choices, Money } from "@/components/DriveGate";
import { Select } from "@/components/ui";
import { money } from "@/lib/money";
import { capacity, fits, matchOpener, newOpener, openerChoices, openerLine, openerLines, PARTS, withExtra, type Load, type OpenerPick } from "@/lib/openers";
import { sixteenths } from "@/lib/tape";

const ON = "border-[rgba(255,214,10,.65)] bg-[rgba(255,214,10,.24)]";
const OFF = "border-[rgba(255,255,255,.16)] bg-[rgba(255,255,255,.06)]";

// An opener for one gate. It's matched to the gate's weight and length, and can be changed.
export default function OpenerPicker({ pick, load, isSized, priceOf, wiring, onWiring, onChange }: { pick: OpenerPick | null | undefined; load: Load; isSized: boolean; priceOf: (name: string) => number; wiring: number; onWiring: (n: number) => void; onChange: (pick: OpenerPick | null) => void }) {
  const set = (patch: Partial<OpenerPick>) => pick && onChange({ ...pick, ...patch });
  const match = pick ? matchOpener(pick, load) : null;
  const total = pick ? openerLines(pick, load).reduce((n, l) => n + l.qty * priceOf(l.name), 0) : 0;
  const count = (label: string, value: number, key: "keypads" | "remotes" | "eyes", name: string) => (
    <label className="grid gap-1 text-[13px] font-extrabold">{label}
      <Select value={String(value)} onChange={(e) => set({ [key]: Number(e.target.value) })}>{[0, 1, 2, 3, 4].map((n) => <option key={n} value={String(n)}>{n ? `${n}, ${money(n * priceOf(name))}` : "None"}</option>)}</Select>
    </label>
  );
  return (
    <div className="mt-4 rounded-xl border border-[rgba(255,255,255,.25)] p-3 pt-0">
      <Choices label="Electric opener" value={pick ? "yes" : "no"} options={[["no", "No opener"], ["yes", "Add an opener"]]} onPick={(v) => onChange(v === "no" ? null : pick ?? newOpener())} />
      {!pick || !match ? null : !isSized ? <div role="status" className="mt-2 text-[13px] font-extrabold text-[rgb(255,225,90)]">Type the gate&apos;s size first, and one gets matched to it.</div> : (
        <>
          <Choices label="Power" value={pick.power} options={[["plug", "Electrician runs power"], ["solar", "Solar"]]} onPick={(power) => onChange({ ...pick, power, key: undefined })} />
          <div className="mt-3 text-[13px]">{load.sides === 2 ? "Each side" : "The gate"} is {sixteenths(load.long)} long and about <b>{withExtra(load.pounds)} lb</b>, with some added for hardware and wet weather.</div>
          <div className="mt-2 grid gap-2" role="group" aria-label="Which opener">
            {openerChoices(load, pick.power).map((o) => {
              const isOn = match.opener?.key === o.key;
              const most = capacity(o, load.long);
              return (
                <div key={o.key} className={"rounded-xl border-2 p-2 " + (isOn ? ON : OFF)}>
                  <button type="button" data-no-swipe="true" aria-pressed={isOn} onClick={() => set({ key: isOn && !match.isAuto ? undefined : o.key })} className="block min-h-11 w-full text-left">
                    <span className="flex items-baseline justify-between gap-2 text-[15px] font-black"><span>{isOn ? "✓ " : ""}{o.name}</span><span className="tabular-nums">{money(priceOf(openerLine(o, load.sides)))}</span></span>
                    <span className={"block text-[13px] font-extrabold " + (fits(o, load) ? "text-[rgb(130,240,175)]" : "text-[rgb(255,225,90)]")}>{most ? `Moves up to ${most} lb at this length${fits(o, load) ? "" : ". Too small"}` : "This gate is too long for it"}</span>
                    <span className="block text-[13px]">{o.mount === "arm" ? "Arm on the post and gate" : "Sits on a concrete pad"}. {o.comes}.</span>
                    {isOn ? <span className="block text-[12px]">{match.isAuto ? "Picked for you: the least expensive one that moves it." : "You picked this one. Tap it again to match automatically."}</span> : null}
                  </button>
                  <a href={o.url} target="_blank" rel="noreferrer" className="flex min-h-11 items-center text-[13px] font-extrabold underline underline-offset-2">See it</a>
                </div>
              );
            })}
          </div>
          {match.warnings.map((w) => <div key={w} role="status" className="mt-2 rounded-xl border border-[rgba(255,214,10,.55)] bg-[rgba(255,214,10,.14)] px-3 py-2 text-[13px] font-extrabold">{w}</div>)}
          <div className="mt-3 grid grid-cols-2 gap-3">
            {count("Keypads", pick.keypads, "keypads", PARTS.keypad.name)}
            {count("Extra remotes", pick.remotes, "remotes", PARTS.remote.name)}
            {count("Extra photo eyes", pick.eyes, "eyes", PARTS.eye.name)}
            <label className="grid gap-1 text-[13px] font-extrabold">Exit loop
              <Select value={pick.hasLoop ? "1" : "0"} onChange={(e) => set({ hasLoop: e.target.value === "1" })}><option value="0">None</option><option value="1">Yes, {money(priceOf(PARTS.loop.name))}</option></Select>
            </label>
          </div>
          <div className="mt-3 text-[15px] font-black">Opener and parts: {money(total)}</div>
          <div className="mt-1 text-[12px]">The safety rules want a sensor anywhere the moving gate could trap someone, so one extra photo eye is counted. Have the electrician check what this spot needs. Shipping{match.opener?.mount === "pad" ? ", the concrete pad" : ""} and wire aren&apos;t counted.</div>
          <Money label="Electrician, if it goes through you" notes={["Added to the materials, with your normal markup.", "Leave it blank and the quote says wiring isn't included."]} value={wiring} onChange={onWiring} />
        </>
      )}
    </div>
  );
}
