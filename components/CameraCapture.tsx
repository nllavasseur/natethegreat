"use client";

import React from "react";
import { PrimaryButton, SecondaryButton } from "@/components/ui";

// Full-screen camera that hands over each photo as it's taken and stays open for
// the next one.
export default function CameraCapture({
  warning,
  onPhoto,
  onClose
}: {
  warning?: string;
  onPhoto: (photo: File) => void;
  onClose: () => void;
}) {
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const [facing, setFacing] = React.useState<"environment" | "user">("environment");
  const [status, setStatus] = React.useState<"starting" | "ready" | "blocked">("starting");
  const [count, setCount] = React.useState(0);
  const [last, setLast] = React.useState("");
  const [flash, setFlash] = React.useState(false);
  const lastRef = React.useRef("");

  React.useEffect(() => {
    let stopped = false;
    let stream: MediaStream | null = null;
    const video = videoRef.current;

    const start = async () => {
      setStatus("starting");
      try {
        const next = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: facing, width: { ideal: 2560 }, height: { ideal: 1440 } }
        });
        if (stopped || !video) return next.getTracks().forEach((t) => t.stop());
        stream = next;
        video.srcObject = next;
        await video.play().catch(() => {});
        if (!stopped) setStatus("ready");
      } catch {
        if (!stopped) setStatus("blocked");
      }
    };
    // The phone turns the camera off when the app goes to the background.
    const onVisible = () => {
      if (document.visibilityState === "visible" && stream?.getVideoTracks().some((t) => t.readyState === "ended")) void start();
    };

    void start();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", onVisible);
      stream?.getTracks().forEach((t) => t.stop());
      if (video) video.srcObject = null;
    };
  }, [facing]);

  React.useEffect(() => () => URL.revokeObjectURL(lastRef.current), []);

  const add = (photo: File) => {
    onPhoto(photo);
    URL.revokeObjectURL(lastRef.current);
    lastRef.current = URL.createObjectURL(photo);
    setLast(lastRef.current);
    setCount((n) => n + 1);
  };

  const snap = () => {
    const video = videoRef.current;
    if (!video?.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d")!.drawImage(video, 0, 0);
    setFlash(true);
    window.setTimeout(() => setFlash(false), 120);
    canvas.toBlob((blob) => blob && add(new File([blob], "camera.jpg", { type: "image/jpeg" })), "image/jpeg", 0.9);
  };

  return (
    <div className="vf-sharp fixed inset-0 z-[95] flex flex-col bg-black select-none" role="dialog" aria-modal="true" aria-label="Camera" data-no-swipe="true">
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <video ref={videoRef} playsInline muted autoPlay className="absolute inset-0 h-full w-full object-contain" />
        {flash ? <div className="absolute inset-0 bg-white" /> : null}
        {warning ? (
          <div role="alert" className="absolute inset-x-3 top-[calc(env(safe-area-inset-top)+12px)] rounded-xl bg-[rgba(120,80,0,.92)] px-3 py-2 text-center text-[13px] font-extrabold">{warning}</div>
        ) : null}
        {status === "starting" ? <div className="absolute inset-0 grid place-items-center text-sm text-[var(--muted)]">Starting camera…</div> : null}
        {status === "blocked" ? (
          <div className="absolute inset-0 grid place-items-center p-6 text-center">
            <div className="grid gap-4 max-w-[340px]">
              <div className="text-sm">The camera couldn&apos;t start here. You can still use your device&apos;s own camera, one photo at a time.</div>
              <label className="cursor-pointer rounded-xl border border-[rgba(255,255,255,.16)] bg-[rgba(31,77,58,.85)] px-4 py-3 text-sm font-extrabold">
                Open device camera
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) add(file);
                  }}
                />
              </label>
            </div>
          </div>
        ) : null}
      </div>

      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 pt-4 pb-[calc(env(safe-area-inset-bottom)+20px)]">
        <div className="flex min-w-0 items-center gap-2">
          {last ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={last} alt="Last photo taken" className="h-14 w-14 rounded-xl border border-[rgba(255,255,255,.3)] object-cover" />
          ) : null}
          {count ? <div role="status" className="text-[12px] font-extrabold">{count} added</div> : null}
        </div>
        <button
          type="button"
          aria-label="Take photo"
          disabled={status !== "ready"}
          onClick={snap}
          className="h-[72px] w-[72px] rounded-full border-4 border-white p-1 disabled:opacity-40"
          style={{ touchAction: "manipulation", borderRadius: 999 }}
        >
          <span className="block h-full w-full rounded-full bg-white active:scale-90 transition" />
        </button>
        <div className="flex flex-wrap justify-end gap-2">
          <SecondaryButton onClick={() => setFacing((f) => (f === "environment" ? "user" : "environment"))}>Flip</SecondaryButton>
          <PrimaryButton onClick={onClose}>Done</PrimaryButton>
        </div>
      </div>
    </div>
  );
}
