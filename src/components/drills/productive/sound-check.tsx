"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CheckCircle, Microphone, Warning, X } from "@phosphor-icons/react";

import { words } from "@/lib/speaking/stats";
import { cn } from "@/lib/utils";

/**
 * The sound check on the Speaking hub.
 *
 * Every drill behind this page records a clip and grades what the browser's
 * own recogniser heard. Two things can make all six useless and neither is
 * visible from the grid: the microphone can be blocked, and the browser can
 * ship no `SpeechRecognition` at all — Safari and Firefox do not, which is a
 * large share of the phones this is opened on. Until now a reader found that
 * out four screens in, after picking a drill, reading its brief, pressing
 * record and speaking for twenty seconds into nothing.
 *
 * So the check happens here, before the reader spends anything, and it is a
 * real one rather than a capability sniff: it opens the mic, draws the level
 * off an `AnalyserNode` so the reader can see they are being heard, runs the
 * same recogniser the drills run, and prints back the words it caught against
 * a fixed sentence. That last part is the point — a green "mic works" that
 * has not proved the *recogniser* works is exactly the reassurance that leads
 * someone into a drill that cannot score them.
 *
 * It remembers a pass for a fortnight and collapses to one line, because a
 * banner that survives its own good news is an ad.
 */

const SENTENCE = "The examiner asks about your hometown and your work.";
/** Words the check is scored on — a hit rate under this reads as a failure. */
const PASS_RATIO = 0.6;
const LISTEN_MS = 7000;
const KEY = "imora:speaking:soundcheck:v1";
const REMEMBER_MS = 14 * 24 * 60 * 60 * 1000;

type Recognizer = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function recognizerCtor(): (new () => Recognizer) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => Recognizer;
    webkitSpeechRecognition?: new () => Recognizer;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** How much of the sentence came back, 0–1. Order-free: a recogniser drops words, it does not scramble them. */
function heardRatio(said: string): number {
  const want = new Set(words(SENTENCE));
  const got = new Set(words(said));
  let hit = 0;
  for (const w of want) if (got.has(w)) hit++;
  return want.size === 0 ? 0 : hit / want.size;
}

/**
 * `asking` is its own state and not a detail.
 *
 * `getUserMedia` does not resolve until the reader answers Chrome's
 * permission bubble, which is anchored to the address bar and easy to miss —
 * so the strip spent that whole time saying "read this aloud" beside a dead
 * level meter, telling someone to talk into a microphone that was not open
 * yet and giving them no idea why nothing moved.
 */
type Phase = "idle" | "asking" | "listening" | "pass" | "weak" | "blocked";

/**
 * What the browser can do and what it did last time, as an external store.
 *
 * Both facts are the client's alone — the server cannot know whether this
 * browser ships a recogniser or when the reader last passed — so they are
 * read through `useSyncExternalStore` rather than set from an effect, the
 * same shape `useSpeech` uses for its own `supported` flag. The server
 * snapshot is the common case (a recogniser, no stored pass), so a
 * first-time visitor on Chrome gets the right strip on the first paint and
 * nothing moves under them; a returning reader's strip collapses on
 * hydration, which is a shrink rather than a wrong claim.
 */
const store = (() => {
  const SERVER = { recognises: true, remembered: false };
  let cache: typeof SERVER | null = null;
  const listeners = new Set<() => void>();
  const read = () => {
    let remembered = false;
    try {
      const raw = localStorage.getItem(KEY);
      const at = raw ? Number(JSON.parse(raw)?.at) : 0;
      remembered = Number.isFinite(at) && at > 0 && Date.now() - at < REMEMBER_MS;
    } catch {
      /* private mode — the check simply runs again */
    }
    return { recognises: recognizerCtor() !== null, remembered };
  };
  return {
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    get: () => (cache ??= read()),
    getServer: () => SERVER,
    /** Record a pass and tell anyone reading. */
    pass() {
      try {
        localStorage.setItem(KEY, JSON.stringify({ at: Date.now() }));
      } catch {
        /* private mode */
      }
      cache = null;
      for (const fn of listeners) fn();
    },
  };
})();

export function SoundCheck() {
  const { recognises, remembered } = useSyncExternalStore(store.subscribe, store.get, store.getServer);
  /** "Check again" reopens the strip for this visit; it does not forget the pass. */
  const [expanded, setExpanded] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [level, setLevel] = useState(0);
  const [said, setSaid] = useState("");
  const [dismissed, setDismissed] = useState(false);

  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const recRef = useRef<Recognizer | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saidRef = useRef("");

  const teardown = useCallback(() => {
    if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    try {
      recRef.current?.stop();
    } catch {
      /* already stopped */
    }
    recRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    void ctxRef.current?.close().catch(() => {});
    ctxRef.current = null;
    setLevel(0);
  }, []);

  useEffect(() => () => teardown(), [teardown]);

  const finish = useCallback(() => {
    const ratio = heardRatio(saidRef.current);
    // No recogniser means the transcript proves nothing, so the mic opening at
    // all is the whole test that browser can pass.
    const ok = recognizerCtor() === null ? true : ratio >= PASS_RATIO;
    // The verdict first. Tearing down touches four platform APIs and any one
    // of them throwing would otherwise leave the strip listening forever, mic
    // light on, with no way back to the button.
    setPhase(ok ? "pass" : "weak");
    if (ok) store.pass();
    teardown();
  }, [teardown]);

  const run = useCallback(async () => {
    setSaid("");
    saidRef.current = "";
    setPhase("asking");

    let stream: MediaStream;
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("no mic");
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setPhase("blocked");
      return;
    }
    streamRef.current = stream;
    setPhase("listening");

    // The level meter. An `AnalyserNode` on the live stream, not on the
    // recorded blob: the reader needs to see the bar move *while* they talk,
    // which is the half of the check that says "it is you, not the page".
    try {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      ctxRef.current = ctx;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const buf = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteTimeDomainData(buf);
        let peak = 0;
        for (const v of buf) peak = Math.max(peak, Math.abs(v - 128));
        // Speech peaks well below the ceiling; scale so a normal voice fills
        // most of the bar rather than nudging the first tenth of it.
        setLevel(Math.min(1, (peak / 128) * 3.2));
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      /* No Web Audio — the recogniser half still works, the bar just stays flat. */
    }

    const Ctor = recognizerCtor();
    if (Ctor) {
      try {
        const rec = new Ctor();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = "en-US";
        rec.onresult = (e) => {
          let chunk = "";
          for (let i = e.resultIndex; i < e.results.length; i++) chunk += e.results[i]![0].transcript;
          const next = `${saidRef.current} ${chunk}`.trim();
          saidRef.current = next;
          setSaid(next);
        };
        rec.onerror = () => {};
        rec.onend = () => {};
        rec.start();
        recRef.current = rec;
      } catch {
        /* fall through — the mic opened, which is what a no-recogniser browser can prove */
      }
    }

    timerRef.current = setTimeout(finish, LISTEN_MS);
  }, [finish]);

  if (dismissed) return null;

  /**
   * One quiet line is the resting state, not a panel.
   *
   * The check was a bordered block with a heading, a paragraph and a button,
   * which is a lot of screen for a thing most readers pass once and never
   * think about again — and it sat directly above the six cards they came
   * for. It opens into the full thing on a click, and opens itself when
   * there is genuinely something wrong: a blocked microphone, or a browser
   * that ships no recogniser, both of which make every drill below useless
   * and so are worth interrupting for.
   */
  const quiet = !expanded && phase === "idle" && recognises;
  if (quiet) {
    return (
      <button
        type="button"
        onClick={() => setExpanded(true)}
        className="flex w-full items-center gap-1.5 rounded-lg px-1 py-1 text-left text-xs text-muted-foreground/70 transition-colors hover:text-foreground"
      >
        {remembered ? (
          <CheckCircle size={14} weight="fill" className="shrink-0 text-primary" />
        ) : (
          <Microphone size={13} weight="fill" className="shrink-0 text-module-speaking" />
        )}
        <span>
          {remembered ? "Mic checked." : "Every drill records you and grades what it hears."}
        </span>
        <span className="font-semibold underline decoration-dotted underline-offset-2">
          {remembered ? "Check again" : "Test your mic"}
        </span>
      </button>
    );
  }

  const ratio = heardRatio(said);

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl border px-4 py-3.5 sm:px-5",
        phase === "pass"
          ? "border-primary/25 bg-primary/[0.06]"
          : // A browser with no recogniser is a standing warning, but only
            // while the check is not mid-flight — an amber strip that says
            // "waiting for the microphone" reads as a failure that has
            // already happened.
            phase === "blocked" || phase === "weak" || (!recognises && phase === "idle")
            ? "border-amber-500/30 bg-amber-500/[0.06]"
            : "border-border bg-card",
      )}
    >
      <button
        type="button"
        onClick={() => {
          teardown();
          setDismissed(true);
        }}
        aria-label="Dismiss the sound check"
        className="absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground/50 transition-colors hover:bg-secondary/60 hover:text-foreground"
      >
        <X size={14} weight="bold" />
      </button>

      <div className="flex flex-col gap-3 pr-7 sm:flex-row sm:items-center sm:gap-4">
        <div className="min-w-0 flex-1 space-y-1">
          <p className="flex items-center gap-1.5 text-sm font-semibold tracking-tight">
            {phase === "pass" ? (
              <>
                <CheckCircle size={16} weight="fill" className="text-primary" />
                {recognises ? "Heard you clearly" : "Mic works"}
              </>
            ) : phase === "blocked" ? (
              <>
                <Warning size={16} weight="fill" className="text-amber-600" /> The microphone is blocked
              </>
            ) : phase === "weak" ? (
              <>
                <Warning size={16} weight="fill" className="text-amber-600" /> Only caught part of that
              </>
            ) : phase === "asking" ? (
              <>
                <Microphone size={16} weight="fill" className="text-module-speaking" /> Waiting for the microphone
              </>
            ) : phase === "listening" ? (
              <>
                <Microphone size={16} weight="fill" className="text-module-speaking" /> Sound check
              </>
            ) : !recognises ? (
              <>
                <Warning size={16} weight="fill" className="text-amber-600" /> This browser cannot transcribe you
              </>
            ) : (
              <>
                <Microphone size={16} weight="fill" className="text-module-speaking" /> Sound check
              </>
            )}
          </p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {phase === "asking" ? (
              "Your browser is asking whether this site may listen. Choose Allow — the recording never leaves your device."
            ) : phase === "listening" ? (
              <>
                Read this aloud: <span className="font-medium text-foreground">“{SENTENCE}”</span>
              </>
            ) : phase === "pass" ? (
              recognises
                ? `${Math.round(ratio * 100)}% of the sentence came back. Every drill below is scored the same way.`
                : "Your clips will record and play back. Scoring needs a typed transcript in this browser — Chrome transcribes for you."
            ) : phase === "blocked" ? (
              "Allow the microphone for this site in your browser’s address bar, then check again. Nothing here works without it."
            ) : phase === "weak" ? (
              "Only some of the words came back. Try somewhere quieter, closer to the mic — or carry on: every drill lets you fix the transcript by hand."
            ) : !recognises ? (
              "Safari and Firefox ship no speech recogniser. The drills still record and play back, but you will have to type what you said for them to score it. Chrome and Edge transcribe as you speak."
            ) : (
              "Every drill below records you and grades what it hears. One sentence to prove your mic and this browser can do that."
            )}
          </p>
          {(phase === "listening" || phase === "weak") && said && (
            <p className="truncate pt-0.5 font-mono text-[11px] text-muted-foreground/70">
              heard: {said}
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-3">
          {phase === "asking" ? (
            <button
              type="button"
              onClick={() => {
                teardown();
                setPhase("idle");
              }}
              className="btn-ghost inline-flex shrink-0 items-center justify-center px-5 text-xs font-bold"
            >
              Cancel
            </button>
          ) : phase === "listening" ? (
            <Meter level={level} />
          ) : (
            <button
              type="button"
              onClick={() => void run()}
              className="btn-solid inline-flex shrink-0 items-center justify-center gap-2 px-5 text-xs font-bold"
            >
              <Microphone size={14} weight="fill" />
              {phase === "idle" ? "Test my mic" : "Check again"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * The live level, as twelve segments rather than a smooth bar.
 *
 * Segments read as "you are being heard" at a glance where a continuous fill
 * reads as a progress bar — and this is not progress, nothing is counting
 * down. They light from the left and the top three are warm, so a reader who
 * is shouting into the phone can see it.
 */
function Meter({ level }: { level: number }) {
  const SEGS = 12;
  const lit = Math.round(level * SEGS);
  return (
    <div className="flex items-center gap-2">
      <div className="flex items-end gap-[3px]" role="img" aria-label="Microphone level">
        {Array.from({ length: SEGS }, (_, i) => (
          <span
            key={i}
            className={cn(
              "w-[3px] rounded-full transition-[height,background-color] duration-75",
              i < lit ? (i >= SEGS - 3 ? "bg-amber-500" : "bg-module-speaking") : "bg-secondary",
            )}
            style={{ height: `${8 + i * 1.5}px` }}
          />
        ))}
      </div>
      <span className="font-mono text-[11px] tabular-nums text-muted-foreground">listening…</span>
    </div>
  );
}
