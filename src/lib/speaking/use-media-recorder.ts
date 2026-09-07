"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type RecorderStatus = "idle" | "recording" | "stopped" | "error";

/**
 * Minimal MediaRecorder wrapper: record → local blob URL for playback.
 * No upload — keep speaking gym simple.
 */
export function useMediaRecorder() {
  const [status, setStatus] = useState<RecorderStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  /**
   * The clip itself, not just a URL for it.
   *
   * `<audio src={blobUrl}>` is a `media-src` load and the CSP allows `blob:`
   * there, but `fetch(blobUrl)` is a `connect-src` request and the CSP does
   * not — so anything that wants the *bytes* (the fluency map decoding them
   * for analysis) has to be handed the Blob rather than sent to fetch its own
   * copy. Which is also one round trip and one redundant copy cheaper.
   */
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  /**
   * The live stream, while one is open.
   *
   * Exposed so a drill can watch the reader's voice *as they speak* rather
   * than only after — the shadowing drill hangs an `AnalyserNode` on this to
   * tell, in real time, whether the reader is keeping up with the model. It
   * is deliberately the same stream the recorder is using: opening a second
   * `getUserMedia` for analysis would show two microphone indicators and, on
   * some devices, fail outright.
   */
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [durationSec, setDurationSec] = useState(0);

  const mediaRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const urlRef = useRef<string | null>(null);

  const clearTimer = () => {
    if (tickRef.current) {
      clearInterval(tickRef.current);
      tickRef.current = null;
    }
  };

  const revokeUrl = () => {
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    }
    setAudioUrl(null);
    setAudioBlob(null);
  };

  const stopStream = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setStream(null);
  };

  const reset = useCallback(() => {
    try {
      if (mediaRef.current?.state === "recording") mediaRef.current.stop();
    } catch {
      /* ignore */
    }
    mediaRef.current = null;
    chunksRef.current = [];
    clearTimer();
    stopStream();
    revokeUrl();
    setDurationSec(0);
    setStatus("idle");
    setError(null);
  }, []);

  useEffect(() => () => reset(), [reset]);

  const start = useCallback(async () => {
    setError(null);
    revokeUrl();
    chunksRef.current = [];
    setDurationSec(0);

    if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("Microphone not supported in this browser.");
      setStatus("error");
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      setStream(stream);

      const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : MediaRecorder.isTypeSupported("audio/mp4")
            ? "audio/mp4"
            : "";

      const rec = mime
        ? new MediaRecorder(stream, { mimeType: mime })
        : new MediaRecorder(stream);
      mediaRef.current = rec;

      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        clearTimer();
        stopStream();
        const blob = new Blob(chunksRef.current, {
          type: rec.mimeType || "audio/webm",
        });
        if (blob.size > 0) {
          const url = URL.createObjectURL(blob);
          urlRef.current = url;
          setAudioUrl(url);
          setAudioBlob(blob);
        }
        setStatus("stopped");
      };

      rec.start(250);
      setStatus("recording");
      tickRef.current = setInterval(() => {
        setDurationSec((s) => s + 1);
      }, 1000);
      return true;
    } catch {
      setError("Microphone permission denied or unavailable.");
      setStatus("error");
      stopStream();
      return false;
    }
  }, []);

  const stop = useCallback(() => {
    const rec = mediaRef.current;
    if (!rec || rec.state === "inactive") {
      clearTimer();
      stopStream();
      setStatus((s) => (s === "recording" ? "stopped" : s));
      return;
    }
    try {
      rec.stop();
    } catch {
      setStatus("stopped");
      clearTimer();
      stopStream();
    }
  }, []);

  return {
    status,
    error,
    audioUrl,
    audioBlob,
    stream,
    durationSec,
    start,
    stop,
    reset,
    isRecording: status === "recording",
  };
}
