"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type CameraStatus = "idle" | "opening" | "live" | "audio-only" | "denied";

/** First container this browser can record into — Chrome writes WebM, Safari MP4. */
function pickMime(video: boolean): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  const list = video
    ? ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"]
    : ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
  return list.find((m) => MediaRecorder.isTypeSupported(m));
}

/**
 * The reader's camera and microphone, as one stream, for the examiner room.
 *
 * One `getUserMedia` for both rather than the camera here and the mic through
 * `useMediaRecorder`: two captures show two indicators, and on some phones
 * the second one fails while the first holds the device. So this hook owns
 * the only stream, and the three things the room needs hang off it — the live
 * preview, a loudness meter, and a recorder for the reader's own answer.
 *
 * Falls back to audio only when there is no camera or it is refused, so the
 * room still works as a voice rehearsal with a placeholder where the face
 * would be. Nothing leaves the device: a take is a blob URL, revoked on the
 * next take and on unmount.
 *
 * `levelRef` is a ref, not state, on purpose. It changes every frame, and the
 * things that read it (the speaking ring, the meter) write a CSS variable in
 * their own animation frame instead of re-rendering the room sixty times a
 * second.
 */
export function useCamera() {
  const [status, setStatus] = useState<CameraStatus>("idle");
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [take, setTake] = useState<{ url: string; video: boolean } | null>(null);
  const levelRef = useRef(0);

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const tickRef = useRef<number | null>(null);
  const takeUrlRef = useRef<string | null>(null);
  const startedRef = useRef(0);

  const open = useCallback(async () => {
    if (streamRef.current) return true;
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus("denied");
      return false;
    }
    setStatus("opening");
    let s: MediaStream | null = null;
    try {
      s = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 960 }, height: { ideal: 720 } },
        audio: { echoCancellation: true, noiseSuppression: true },
      });
    } catch {
      try {
        s = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch {
        setStatus("denied");
        return false;
      }
    }
    streamRef.current = s;
    setStream(s);
    setStatus(s.getVideoTracks().length > 0 ? "live" : "audio-only");
    return true;
  }, []);

  // The meter. The gate adapts — a running floor and ceiling — for the same
  // reason the shadowing drill's does: a laptop across the desk and a phone at
  // the chin are an order of magnitude apart, and a fixed threshold is right
  // for one of them.
  useEffect(() => {
    if (!stream || stream.getAudioTracks().length === 0) return;
    let raf: number | null = null;
    let ctx: AudioContext | null = null;
    try {
      const Ctx =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctx = new Ctx();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const buf = new Uint8Array(analyser.frequencyBinCount);
      let lo = 1;
      let hi = 0;
      const tick = () => {
        analyser.getByteTimeDomainData(buf);
        let peak = 0;
        for (const v of buf) peak = Math.max(peak, Math.abs(v - 128));
        const level = Math.min(1, peak / 128);
        lo = Math.min(lo + 0.0005, level);
        hi = Math.max(hi * 0.999, level, lo + 0.05);
        const norm = (level - lo) / (hi - lo);
        // Eased, so the ring breathes with the voice instead of flickering.
        levelRef.current += (Math.max(0, Math.min(1, norm)) - levelRef.current) * 0.25;
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    } catch {
      /* No Web Audio — the ring simply stays still. */
    }
    return () => {
      if (raf != null) cancelAnimationFrame(raf);
      void ctx?.close().catch(() => {});
      levelRef.current = 0;
    };
  }, [stream]);

  const clearTake = useCallback(() => {
    if (takeUrlRef.current) URL.revokeObjectURL(takeUrlRef.current);
    takeUrlRef.current = null;
    setTake(null);
  }, []);

  /** Stop the take. Returns how long it ran, in whole seconds. */
  const stop = useCallback(() => {
    const secs = startedRef.current ? Math.round((Date.now() - startedRef.current) / 1000) : 0;
    startedRef.current = 0;
    if (tickRef.current != null) window.clearInterval(tickRef.current);
    tickRef.current = null;
    const rec = recorderRef.current;
    if (rec && rec.state !== "inactive") rec.stop();
    recorderRef.current = null;
    setRecording(false);
    return secs;
  }, []);

  /**
   * Start a take. `cap` stops it by itself and hands `onCap` the seconds, so
   * the caller files the take the same way whether it ended by hand or by clock.
   */
  const record = useCallback((cap?: number, onCap?: (seconds: number) => void) => {
    const s = streamRef.current;
    if (!s || typeof MediaRecorder === "undefined") return false;
    clearTake();
    const video = s.getVideoTracks().length > 0;
    const mimeType = pickMime(video);
    let rec: MediaRecorder;
    try {
      rec = new MediaRecorder(s, mimeType ? { mimeType } : undefined);
    } catch {
      return false;
    }
    chunksRef.current = [];
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };
    rec.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: rec.mimeType || mimeType || (video ? "video/webm" : "audio/webm") });
      const url = URL.createObjectURL(blob);
      takeUrlRef.current = url;
      setTake({ url, video });
    };
    rec.start(250);
    recorderRef.current = rec;
    setSeconds(0);
    setRecording(true);
    const t0 = Date.now();
    startedRef.current = t0;
    tickRef.current = window.setInterval(() => {
      const secs = Math.floor((Date.now() - t0) / 1000);
      setSeconds(secs);
      if (cap && secs >= cap) onCap?.(stop());
    }, 250);
    return true;
  }, [clearTake, stop]);


  useEffect(
    () => () => {
      if (tickRef.current != null) window.clearInterval(tickRef.current);
      const rec = recorderRef.current;
      if (rec && rec.state !== "inactive") rec.stop();
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      if (takeUrlRef.current) URL.revokeObjectURL(takeUrlRef.current);
    },
    [],
  );

  return { status, stream, open, levelRef, record, stop, recording, seconds, take, clearTake };
}
