"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import React from "react";
import ContractPhotos from "@/components/ContractPhotos";
import { NoteForm, NoteMessage } from "@/components/CrewNotes";
import PullToRefresh from "@/components/PullToRefresh";
import ContactButtons from "@/components/crew/ContactButtons";
import { installDates, useCrew } from "@/components/crew/CrewShell";
import { GlassCard, PrimaryButton, SecondaryButton } from "@/components/ui";
import { buildRows } from "@/lib/buildDetails";
import { fetchCrewJob, fetchCrewJobStamp, readSavedCrewJob, type CrewJob } from "@/lib/crewStore";
import { addInstallPhoto, fetchInstallPhotos, installPhotoCaption, removeInstallPhoto, type InstallPhoto } from "@/lib/installPhotos";
import { withoutMissingStyles, type JobPhoto } from "@/lib/jobPhotos";

const CHECK_MS = 5_000;
const SLOW_CHECK_MS = 60_000;

const GATES = { none: "", walk: "Walk gate", double: "Double gate" };

function jobPhotoList(job: CrewJob): JobPhoto[] {
  const seen = new Set<string>();
  return [
    { src: job.projectPhotoUrl ?? "", note: "Project photo" },
    ...job.styles.map((s) => ({ src: s.thumb, note: s.name, isStyle: true })),
    ...job.preInstallPhotos.map((p) => ({ src: p.src, note: p.note ?? "" }))
  ].filter((p) => p.src && !seen.has(p.src) && seen.add(p.src));
}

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
  const allPhotos = [...photos, ...(installPhotos ?? []).map((p) => ({ src: p.src, note: installPhotoCaption(p) }))];
  const canAdd = me.role === "crew";
  // A section with no style of its own belongs to the first.
  const all = job.builds ?? [];
  const buildOf = (s: CrewJob["segments"][number]) => all.find((b) => b.id && b.id === s.build) ?? all[0];
  const builds = all
    .map((build) => ({
      build,
      rows: buildRows(build, job.design ?? null),
      sections: job.segments.filter((s) => buildOf(s) === build).map((s) => s.label).filter(Boolean).join(", ")
    }))
    .filter((b) => b.rows.length);
  const gateText = (s: CrewJob["segments"][number]) => {
    const width = buildOf(s)?.fenceType === "vinyl" && s.id ? Number(buildOf(s).details.vinylGateWidths?.[s.id]) : 0;
    return GATES[s.gate] + (width && s.gate !== "none" ? ` ${width}"${s.gate === "double" ? " each side" : ""}` : "");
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
          targets={[{ audience: "office", label: "Office", help: "The office gets a notification." }]}
          onClose={() => setWriting(false)}
          onPosted={(text) => {
            setWriting(false);
            setNoteMessage(text);
          }}
        />
      ) : null}
      {noteMessage ? <NoteMessage text={noteMessage} onClose={clearNoteMessage} /> : null}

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
              {photos.map((p, i) => <PhotoTile key={p.src} src={p.src} caption={p.note} onOpen={() => setOpenAt(i + 1)} />)}
            </div>
          </div>
        ) : null}
      </GlassCard>

      {job.notes?.trim() ? (
        <Section title="Notes"><div className="whitespace-pre-wrap break-words text-sm">{job.notes}</div></Section>
      ) : null}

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
          <div className="grid gap-1.5 text-sm">
            {job.segments.map((s, i) => (
              <div key={i} className="flex justify-between gap-3">
                <span className="font-extrabold">{s.label || `Section ${i + 1}`}</span>
                <span className="text-right">{[`${feet(s.length)} ft`, s.removed ? "" : gateText(s), s.removed ? "Tear-out only" : s.tearOut ? "Tear out old fence" : ""].filter(Boolean).join(" · ")}</span>
              </div>
            ))}
            {tearOut ? <div className="mt-1 border-t border-[rgba(255,255,255,.2)] pt-2 font-extrabold">Tear-out: {tearOut} ft</div> : null}
          </div>
        </Section>
      ) : null}

      {job.extraWork.length ? <Section title="Extra work"><div className="text-sm">{job.extraWork.join(", ")}</div></Section> : null}

      <Section title="Materials">
        {job.materials.length ? (
          <div className="divide-y divide-[rgba(255,255,255,.12)] text-sm">
            {job.materials.map((m, i) => (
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
                <PhotoTile src={p.src} caption={installPhotoCaption(p)} onOpen={() => setOpenAt(photos.length + i + 1)} />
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
