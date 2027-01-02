"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import React from "react";
import { isFeeName } from "@/lib/totals";
import ContractPhotos from "@/components/ContractPhotos";
import DigTickets from "@/components/DigTickets";
import { NoteForm, NoteMessage, OFFICE_TARGET } from "@/components/CrewNotes";
import PullToRefresh from "@/components/PullToRefresh";
import ContactButtons from "@/components/crew/ContactButtons";
import { installDates, useCrew } from "@/components/crew/CrewShell";
import { GlassCard, PrimaryButton, SecondaryButton } from "@/components/ui";
import { GatePostsCard } from "@/components/GatePosts";
import { buildRows } from "@/lib/buildDetails";
import { woodBuild, woodTitle } from "@/lib/woodSpecs";
import { fetchCrewJob, fetchCrewJobStamp, readSavedCrewJob, type CrewJob } from "@/lib/crewStore";
import { addInstallPhoto, fetchInstallPhotos, installPhotoCaption, removeInstallPhoto, type InstallPhoto } from "@/lib/installPhotos";
import { isHomestead } from "@/lib/homestead";
import { fenceGate } from "@/lib/vinylMix";
import { chainFt, chainPick, gateFt } from "@/lib/chainLink";
import DriveGatePrints from "@/components/DriveGatePrints";
import { chainGateTitle } from "@/lib/chainGate";
import { chainGateRunsOf } from "@/lib/chainGateRuns";
import { driveRunsOf } from "@/lib/driveGate";
import { gateSlides } from "@/lib/gateSpacing";
import { buildSlides, inOrder, withoutMissingStyles, type JobPhoto } from "@/lib/jobPhotos";

const CHECK_MS = 5_000;
const SLOW_CHECK_MS = 60_000;

const GATES = { none: "", walk: "Walk gate", double: "Double gate" };

function jobPhotoList(job: CrewJob): JobPhoto[] {
  const seen = new Set<string>();
  return [
    { src: job.projectPhotoUrl ?? "", note: "Project photo", part: "print" as const },
    ...job.styles.map((s) => ({ src: s.thumb, note: s.name, isStyle: true, part: "style" as const })),
    ...job.preInstallPhotos.map((p) => ({ src: p.src, note: p.note ?? "" }))
  ].filter((p) => p.src && !seen.has(p.src) && seen.add(p.src));
}

const drawingName = ({ wood, vinyl, chain }: JobPhoto) => (chain ? `${chain.name}, ${chainFt(chainPick(chain.name, chain.pick).height)}` : wood ? `${woodTitle(wood.name)}, ${Math.floor(woodBuild(wood.name, wood.details).build.heightIn / 12)}'` : `${vinyl?.name}, ${vinyl?.pick.height}'`);

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <GlassCard className="p-4">
      <div className="mb-2 text-base font-extrabold">{title}</div>
      {children}
    </GlassCard>
  );
}

function PhotoTile({ src, caption, onOpen }: { src: string; caption: string; onOpen: () => void }) {
  return (
    <button type="button" aria-label={`Open photo${caption ? `: ${caption}` : ""}`} onClick={onOpen} className="block w-full min-w-0 text-left">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" className="aspect-square w-full rounded-xl border border-[rgba(255,255,255,.18)] bg-[rgba(0,0,0,.2)] object-cover" draggable={false} />
      {caption ? <div className="mt-1 line-clamp-2 text-[12px] text-[var(--muted)] first-letter:uppercase">{caption}</div> : null}
    </button>
  );
}

// The database leaves out delivery and the other fees, but not one added since.
const isPart = (m: { name: string }) => !isFeeName(m.name);

export default function CrewJobPage() {
  const id = String(useParams().id || "");
  const { me, installs, ready } = useCrew();
  const [job, setJob] = React.useState<CrewJob | null>(() => readSavedCrewJob(decodeURIComponent(id)));
  const [state, setState] = React.useState<"loading" | "ok" | "gone" | "offline">("loading");
  const [photos, setPhotos] = React.useState<JobPhoto[]>([]);
  const [installPhotos, setInstallPhotos] = React.useState<InstallPhoto[] | null>(null);
  const [openAt, setOpenAt] = React.useState(0);
  const [waiting, setWaiting] = React.useState<File[]>([]);
  const [failed, setFailed] = React.useState<File[]>([]);
  const [removing, setRemoving] = React.useState("");
  const [removeError, setRemoveError] = React.useState("");
  const [writing, setWriting] = React.useState(false);
  const [noteMessage, setNoteMessage] = React.useState("");
  const clearNoteMessage = React.useCallback(() => setNoteMessage(""), []);
  const fileRef = React.useRef<HTMLInputElement | null>(null);
  const jobId = decodeURIComponent(id);

  const load = React.useCallback(async () => {
    await Promise.all([
      fetchCrewJob(jobId).then((res) => {
        if (!res.ok) return setState(res.notAllowed ? "gone" : "offline");
        setJob(res.data);
        setState(res.data ? "ok" : "gone");
      }),
      fetchInstallPhotos(jobId).then((list) => list && setInstallPhotos(list))
    ]);
  }, [jobId]);

  // Keeps up with changes the office makes while the job is open.
  React.useEffect(() => {
    let stopped = false;
    let checking = false;
    let last: string | null | undefined = null;
    let loadedAt = 0;
    const check = async () => {
      if (checking || document.visibilityState !== "visible") return;
      checking = true;
      const stamp = await fetchCrewJobStamp(jobId);
      const changed = stamp === undefined ? Date.now() - loadedAt > SLOW_CHECK_MS : stamp !== null && stamp !== last;
      if (!stopped && (changed || !loadedAt)) {
        last = stamp;
        loadedAt = Date.now();
        await load();
      }
      checking = false;
    };
    const onCheck = () => void check();
    const first = window.setTimeout(onCheck, 0);
    const poll = window.setInterval(onCheck, CHECK_MS);
    document.addEventListener("visibilitychange", onCheck);
    window.addEventListener("online", onCheck);
    return () => {
      stopped = true;
      window.clearTimeout(first);
      window.clearInterval(poll);
      document.removeEventListener("visibilitychange", onCheck);
      window.removeEventListener("online", onCheck);
    };
  }, [jobId, load]);

  React.useEffect(() => {
    if (!job) return;
    let cancelled = false;
    void withoutMissingStyles(jobPhotoList(job)).then((list) => !cancelled && setPhotos(list));
    return () => {
      cancelled = true;
    };
  }, [job]);

  // One at a time, so a weak signal isn't split between them.
  const uploading = waiting[0];
  React.useEffect(() => {
    if (!uploading) return;
    let cancelled = false;
    void addInstallPhoto(jobId, me.id, uploading)
      .then(async () => {
        const list = await fetchInstallPhotos(jobId);
        if (!cancelled && list) setInstallPhotos(list);
      })
      .catch(() => !cancelled && setFailed((prev) => [...prev, uploading]))
      .finally(() => !cancelled && setWaiting((prev) => prev.filter((f) => f !== uploading)));
    return () => {
      cancelled = true;
    };
  }, [jobId, me.id, uploading]);

  const back = <Link href="/crew" className="inline-block py-1 text-sm font-extrabold underline underline-offset-2">Back to schedule</Link>;
  if (!job || state === "gone")
    return (
      <div className="space-y-3">
        {back}
        <GlassCard className="p-4 text-sm">
          {state === "loading" ? "Loading…" : state === "offline" ? "No connection, and this job hasn't been opened on this phone before." : "This job isn't on the schedule anymore."}
        </GlassCard>
      </div>
    );

  const install = installs.find((j) => j.id === jobId);
  const fence = job.segments.filter((s) => !s.removed);
  const feet = (n: number) => Math.round(n * 100) / 100;
  const lf = feet(fence.reduce((sum, s) => sum + s.length, 0));
  const tearOut = feet(job.segments.filter((s) => s.tearOut).reduce((sum, s) => sum + s.length, 0));
  const canAdd = me.role === "crew";
  // A section with no style of its own belongs to the first.
  const all = job.builds ?? [];
  const buildOf = (s: CrewJob["segments"][number]) => all.find((b) => b.id && b.id === s.build) ?? all[0];
  // Whether the rails are 16' isn't sent, but it's on the materials list. With more than one fence there's no telling whose.
  const [has8, has16] = [8, 16].map((n) => job.materials.some((m) => m.name.startsWith(`2x4 ${n}'`)));
  const isLong = all.length === 1 && has8 !== has16 ? has16 : undefined;
  const drawings = buildSlides(all.map((b) => ({ ...b, details: { ...b.details, scallopedUse16FtRails: isLong, shadowboxUse16FtRails: isLong } })));
  // In an estimate's shape, for its gates.
  const crewDraft = { segments: job.segments.map((s) => ({ id: s.id, label: s.label, length: s.length, removed: s.removed, gateType: s.gate, cardId: s.build })), comboCards: all.map((b) => ({ id: b.id, fenceType: b.fenceType, selectedStyle: { name: b.style }, materialsDetails: b.details })) };
  const allPhotos = inOrder([...drawings, ...gateSlides([crewDraft], true), ...photos, ...(installPhotos ?? []).map((p) => ({ src: p.src, note: installPhotoCaption(p) }))]);
  const openPhoto = (src: string) => setOpenAt(allPhotos.findIndex((p) => p.src === src) + 1);
  const builds = all
    .map((build) => ({
      build,
      rows: buildRows(build, job.design ?? null),
      sections: job.segments.filter((s) => buildOf(s) === build).map((s) => s.label).filter(Boolean).join(", ")
    }))
    .filter((b) => b.rows.length);
  const driveways = driveRunsOf(crewDraft);
  const chainGates = chainGateRunsOf(crewDraft);
  const gateText = (s: CrewJob["segments"][number]) => {
    const drive = driveways.find((r) => r.id === s.id);
    if (drive) return `Driveway gate, ${drive.kind === "double" ? "double" : "single"}, swings ${drive.gate.swing}`;
    const made = chainGates.find((r) => r.id === s.id);
    if (made) return `${chainGateTitle(made.gate, made.kind)}${made.gate.opening ? `, ${made.gate.opening}" opening` : ""}${made.gate.type === "roll" ? (made.kind === "walk" ? `, rolls ${made.gate.rolls}` : "") : `, swings ${made.gate.swing}`}`;
    const chain = buildOf(s)?.fenceType === "chainlink" ? buildOf(s).details.chainLink : null;
    if (chain && s.id && (s.gate === "walk" || s.gate === "double")) return `${GATES[s.gate]} ${gateFt(chainPick(buildOf(s).style, chain), s.id, s.gate)}' opening`;
    const width = buildOf(s)?.fenceType === "vinyl" && s.id ? Number(buildOf(s).details.vinylGateWidths?.[s.id]) : 0;
    const vinyl = buildOf(s)?.fenceType === "vinyl" && s.id && (s.gate === "walk" || s.gate === "double") && buildOf(s).details.vinylGateStyles?.[s.id] ? fenceGate(buildOf(s).style, { vinylColor: "White", vinylPanelHeightFt: 6, vinylPanelWidthFt: 6, vinylTop: "Spade", ...buildOf(s).details }, { id: s.id, kind: s.gate }) : null;
    const gateStyle = vinyl?.isOther ? vinyl.style : "";
    return GATES[s.gate] + (gateStyle ? `, ${gateStyle} style` : "") + (width && s.gate !== "none" ? ` ${width}"${isHomestead(buildOf(s).style) ? " opening" : s.gate === "double" ? " each side" : ""}` : "");
  };

  const remove = async (p: InstallPhoto) => {
    setRemoveError("");
    setRemoving(p.id);
    try {
      await removeInstallPhoto(p);
      setInstallPhotos((prev) => (prev ?? []).filter((x) => x.id !== p.id));
    } catch {
      setRemoveError("Couldn't delete that photo. Check your signal and try again.");
    }
    setRemoving("");
  };

  return (
    <div className="space-y-4">
      <PullToRefresh onRefresh={load} />
      {back}
      {state === "offline" ? (
        <div role="status" className="rounded-xl border border-[rgba(255,214,10,.45)] bg-[rgba(60,50,10,.6)] px-3 py-2 text-[12px] font-extrabold">
          No connection. This job may have changed since you last opened it.
        </div>
      ) : null}

      <div>
        <h1 className="break-words text-2xl font-black leading-tight tracking-tight">{job.customerName || job.title || "Job"}</h1>
        <div className="mt-1 text-sm font-semibold">{install ? installDates(install) : ready ? "No date yet" : ""}</div>
        <div className="text-sm text-[var(--muted)] first-letter:uppercase">{[job.style, `${lf} LF`].filter(Boolean).join(" · ")}</div>
      </div>

      <ContactButtons name={job.customerName || ""} phone={job.phoneNumber || ""} address={job.projectAddress || ""} />
      {canAdd ? <PrimaryButton className="min-h-11 w-full" onClick={() => setWriting(true)}>Note to the office about this job</PrimaryButton> : null}
      {writing ? (
        <NoteForm
          title="Note to the office"
          job={{ id: jobId, name: job.customerName || job.title || "this job" }}
          targets={[OFFICE_TARGET]}
          onClose={() => setWriting(false)}
          onPosted={(text) => {
            setWriting(false);
            setNoteMessage(text);
          }}
        />
      ) : null}
      {noteMessage ? <NoteMessage text={noteMessage} onClose={clearNoteMessage} /> : null}

      <DigTickets jobId={jobId} isOffice={false} canAdd={canAdd} frame={(list) => <Section title="Dig tickets">{list}</Section>} />

      <GlassCard className="grid gap-3 p-4">
        {([["Address", job.projectAddress], ["Phone", job.phoneNumber], ["Email", job.email]] as const).map(([label, value]) =>
          value?.trim() ? (
            <div key={label}>
              <div className="text-[12px] text-[var(--muted)]">{label}</div>
              <div className="break-words text-sm font-extrabold">{value}</div>
            </div>
          ) : null
        )}
        {photos.length ? (
          <div className="border-t border-[rgba(255,255,255,.14)] pt-3">
            <div className="mb-2 text-[12px] text-[var(--muted)]">Job photos</div>
            <div className="grid grid-cols-3 items-start gap-2 sm:grid-cols-5">
              {photos.map((p, i) => <PhotoTile key={p.src} src={p.src} caption={p.note} onOpen={() => openPhoto(p.src)} />)}
            </div>
          </div>
        ) : null}
      </GlassCard>

      {job.notes?.trim() ? (
        <Section title="Notes"><div className="whitespace-pre-wrap break-words text-sm">{job.notes}</div></Section>
      ) : null}

      {drawings.map((p, i) => <PrimaryButton key={p.src} className="min-h-12 w-full" onClick={() => openPhoto(p.src)}>Build drawing{drawings.length > 1 ? ` ${i + 1}: ${drawingName(p)}` : ""}</PrimaryButton>)}

      <DriveGatePrints draft={crewDraft} job={{ name: job.customerName || job.title || "", address: job.projectAddress || "" }} />
      <GatePostsCard draft={crewDraft} isCrew />
      {builds.map(({ build, rows, sections }, i) => (
        <Section key={i} title={builds.length > 1 ? `Build details: ${build.style.charAt(0).toUpperCase()}${build.style.slice(1)}` : "Build details"}>
          {builds.length > 1 && sections ? <div className="mb-2 text-[12px] text-[var(--muted)]">For {sections}</div> : null}
          <div className="divide-y divide-[rgba(255,255,255,.12)] text-sm">
            {rows.map((r) => (
              <div key={r.label} className="flex justify-between gap-4 py-2">
                <span className="shrink-0 text-[var(--muted)]">{r.label}</span>
                <span className="min-w-0 text-right">
                  <span className="break-words font-extrabold">{r.value}</span>
                  {r.changed ? <span className="mt-1 block text-[12px] font-extrabold text-[rgb(255,214,10)]">Different from usual</span> : null}
                </span>
              </div>
            ))}
          </div>
        </Section>
      ))}

      {job.segments.length ? (
        <Section title="Fence">
          <table className="w-full text-sm tabular-nums">
            <thead>
              <tr className="text-[12px] text-[rgba(255,255,255,.8)]">
                <th scope="col" className="pb-1 text-left font-semibold">Section</th>
                <th scope="col" className="px-2 pb-1 text-right font-semibold">LF</th>
                <th scope="col" className="px-2 pb-1 text-left font-semibold">Gate</th>
                <th scope="col" className="pb-1 text-right font-semibold">Removal</th>
              </tr>
            </thead>
            <tbody>
              {job.segments.map((s, i) => (
                <tr key={i} className="border-t border-[rgba(255,255,255,.14)] align-top">
                  <th scope="row" className="break-words py-2 text-left font-extrabold">{s.label || i + 1}</th>
                  {/* Nothing goes back up where it's only a removal. */}
                  <td className="whitespace-nowrap px-2 py-2 text-right">{s.removed ? "–" : feet(s.length)}</td>
                  <td className="px-2 py-2 text-left">{(!s.removed && gateText(s).replace(" gate", "")) || "–"}</td>
                  <td className="whitespace-nowrap py-2 text-right">{s.tearOut ? `${feet(s.length)} ft` : "–"}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-[rgba(255,255,255,.35)] font-extrabold">
                <th scope="row" className="pt-2 text-left">Total</th>
                <td className="whitespace-nowrap px-2 pt-2 text-right">{lf}</td>
                <td className="px-2 pt-2 text-left">{fence.filter((s) => s.gate !== "none").length || "–"}</td>
                <td className="whitespace-nowrap pt-2 text-right">{tearOut ? `${tearOut} ft` : "–"}</td>
              </tr>
            </tfoot>
          </table>
        </Section>
      ) : null}

      {job.extraWork.length ? <Section title="Extra work"><div className="text-sm">{job.extraWork.join(", ")}</div></Section> : null}

      <Section title="Materials">
        {job.materials.some(isPart) ? (
          <div className="divide-y divide-[rgba(255,255,255,.12)] text-sm">
            {job.materials.filter(isPart).map((m, i) => (
              <div key={i} className="flex justify-between gap-3 py-2">
                <span className="min-w-0 break-words">{m.name}</span>
                <span className="shrink-0 font-extrabold">{m.qty} {m.unit}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-sm text-[var(--muted)]">No materials listed.</div>
        )}
      </Section>

      <Section title="Install photos">
        {installPhotos?.length ? (
          <div className="mb-3 grid grid-cols-3 items-start gap-2 sm:grid-cols-5">
            {installPhotos.map((p, i) => (
              <div key={p.id} className="min-w-0">
                <PhotoTile src={p.src} caption={installPhotoCaption(p)} onOpen={() => openPhoto(p.src)} />
                {canAdd && p.addedBy === me.id ? (
                  <button type="button" disabled={Boolean(removing)} onClick={() => window.confirm("Delete this photo?") && void remove(p)} className="py-1 text-[12px] font-extrabold underline underline-offset-2">
                    {removing === p.id ? "Deleting…" : "Delete"}
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        ) : installPhotos ? <div className="mb-3 text-sm text-[var(--muted)]">None yet.</div> : null}
        {removeError ? <div role="alert" className="mb-2 text-[12px] font-extrabold">{removeError}</div> : null}
        {canAdd ? (
          <>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                e.target.value = "";
                setWaiting((prev) => [...prev, ...files]);
              }}
            />
            <PrimaryButton className="w-full py-3" onClick={() => fileRef.current?.click()}>Add install photos</PrimaryButton>
            {waiting.length ? <div role="status" className="mt-2 text-[12px] font-extrabold">Uploading… {waiting.length} left. Keep this page open.</div> : null}
            {failed.length ? (
              <div role="alert" className="mt-2 flex items-center justify-between gap-3 text-[12px] font-extrabold">
                <span>{failed.length} photo{failed.length === 1 ? "" : "s"} didn&apos;t upload.</span>
                <SecondaryButton
                  onClick={() => {
                    setWaiting((prev) => [...prev, ...failed]);
                    setFailed([]);
                  }}
                >
                  Try again
                </SecondaryButton>
              </div>
            ) : null}
          </>
        ) : null}
      </Section>

      {openAt ? <ContractPhotos photos={allPhotos} startAt={openAt} onClose={() => setOpenAt(0)} /> : null}
    </div>
  );
}
