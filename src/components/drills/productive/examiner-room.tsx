"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  ArrowClockwise,
  ArrowRight,
  LockSimple,
  X,
  Pause,
  Play,
  SpeakerHigh,
  Stop,
  User,
  VideoCamera,
  VideoCameraSlash,
} from "@phosphor-icons/react";

import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { AccessBadge } from "@/components/ProPaywall";
import type { ExaminerClip } from "@/data/drills/productive/examiner-clips";
import { OWN_WORDS_LINE, THANK_YOU_LINE, askLine, type SpeakingTurn } from "@/data/drills/productive/examiner-lines";
import type { ProductiveKind } from "@/data/drills/productive/kinds";
import { canAccess, selectFreeDrillIds } from "@/lib/pro/access";
import { pricingHref } from "@/lib/pro/return-path";
import { formatClock } from "@/lib/speaking/stats";
import { cn } from "@/lib/utils";
import TopicReel from "@/components/drills/topic-reel";
import { ExaminerAvatar } from "./examiner-avatar";
import { useModelVoice } from "./model-voice";
import { ACTION, Band, GHOST, Receipt, Stat } from "./shell";
import { getServerSnapshot, getSnapshot, markTopicDone, subscribe } from "./topics-done";
import { useCamera } from "./use-camera";
import { useExaminerVoice } from "./examiner-voice";

/** The longest own-words answer. Part 1 answers run 20–30 seconds; this is headroom, not a target. */
const ANSWER_CAP = 45;

/**
 * One turn, in the order the reader meets it:
 * the examiner asks → the reader reads the model → shadows it → answers alone → watches it back.
 */
type Phase = "ask" | "read" | "shadow" | "own" | "review";

/**
 * The examiner room: a Part 1 interview laid out like a video call.
 *
 * The examiner on one side, the reader's own camera on the other. Nothing is
 * graded and nothing leaves the device — the room exists for confidence, not
 * a score. A reader who freezes in the real test has usually never *heard
 * themselves* give a fluent answer; here they hear a model one, read it, say
 * it in step with the voice while watching their own face do it, and only
 * then answer in their own words, with the recording to watch back.
 *
 * The model answer is the shadowing corpus's rendered clip (`useModelVoice`),
 * so the words light up off the audio's own clock on every browser. Her own
 * lines are rendered too (`useExaminerVoice`), in a different voice from the
 * model's, so the examiner never sounds like she is answering herself.
 *
 * The turns and both sets of clips arrive as props, resolved on the server
 * (`examinerRoomContent`): the scripts are Pro content, and this is a
 * `"use client"` module, so nothing here imports the corpus or its manifests.
 */
export default function ExaminerRoom({
  kind,
  turns,
  examinerClips,
  isPro = true,
  oneTopic = false,
  onFinish,
  immersive = false,
  onLeave,
}: {
  kind: ProductiveKind;
  turns: SpeakingTurn[];
  /** Her rendered lines for these turns, keyed by exact text. A missing line is read by the browser. */
  examinerClips: Record<string, ExaminerClip>;
  /** Decided on the server. Free readers get the first topic, as on every drill reel. */
  isPro?: boolean;
  /** A run is the dealt topic alone — the daily Challenge's one question a day. */
  oneTopic?: boolean;
  /** Called in place of the room's own receipt when the run ends; the caller closes it. */
  onFinish?: (stats: { answers: number; shadows: number; seconds: number }) => void;
  /**
   * Once the call starts, take the whole screen — no app rail, no page around
   * it — the way a video call does. The lobby stays where it was put.
   */
  immersive?: boolean;
  /** The immersive room's close button. Without it the room cannot be left early. */
  onLeave?: () => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const freeIds = useMemo(() => selectFreeDrillIds(turns.map((t) => t.id)), [turns]);
  const isLocked = useCallback((id: string) => !canAccess(isPro, freeIds.has(id)), [isPro, freeIds]);
  const [screen, setScreen] = useState<"brief" | "room" | "done">("brief");
  /** The topics dealt for this run, starting with the one the reel picked. */
  const [order, setOrder] = useState<SpeakingTurn[]>(turns);
  /** Set on the way back from a finished run, so the reel deals the next topic on arrival. */
  const [autoDeal, setAutoDeal] = useState(false);
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>("ask");
  const [talking, setTalking] = useState(false);
  /** Character offset the examiner has reached in her line — drives the caption reveal. */
  const [spokenTo, setSpokenTo] = useState(-1);
  /** The line she is on, lead-in included — what her subtitles print. */
  const [line, setLine] = useState("");
  const [stats, setStats] = useState({ shadows: 0, answers: 0, seconds: 0 });

  const done = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const cam = useCamera();
  const turn = order[index % order.length]!;

  const tokens = useMemo(() => tokenize(turn.script), [turn.script]);
  const marked = useMemo(() => phraseTokens(turn.script, tokens, turn.phrases), [turn, tokens]);
  // A clip whose word count no longer matches its script was rendered from
  // an older edit; the browser voice reads the current words instead.
  const clip = useMemo(() => {
    const c = turn.clip;
    return c && c.words.length === tokens.length ? c : null;
  }, [turn.clip, tokens.length]);
  const voice = useModelVoice(turn.script, clip);
  const nextTurn = order[(index + 1) % order.length]!;
  const examiner = useExaminerVoice(
    [askLine(turn, true), OWN_WORDS_LINE, THANK_YOU_LINE, askLine(turn, false), askLine(nextTurn, true)],
    examinerClips,
  );

  /**
   * A line the examiner is speaking, identified so a stale one cannot act.
   * Skipping ahead cancels the voice, but `say` still resolves — and a
   * resolved "ask" arriving after the reader has moved on must not drag them
   * back to Read.
   */
  const lineRef = useRef(0);

  const say = useCallback(async (text: string) => {
    const id = ++lineRef.current;
    setLine(text);
    setSpokenTo(-1);
    setTalking(true);
    await examiner.say(text, (c) => {
      if (lineRef.current === id) setSpokenTo(c);
    });
    if (lineRef.current !== id) return false;
    setTalking(false);
    setSpokenTo(Infinity);
    return true;
  }, [examiner]);

  const silence = useCallback(() => {
    lineRef.current++;
    examiner.stop();
    setTalking(false);
    setSpokenTo(Infinity);
  }, [examiner]);

  const ask = useCallback(
    async (t: SpeakingTurn, first: boolean) => {
      setPhase("ask");
      if (await say(askLine(t, first))) setPhase("read");
    },
    [say],
  );

  const start = async (id: string) => {
    // The picked topic goes first; the rest follow in their usual order so
    // every turn still gets a turn, just not always the same one first.
    if (isLocked(id)) {
      router.push(pricingHref(pathname));
      return;
    }
    // A free run is the free topics only — the rest of the round is Pro.
    const playable = turns.filter((t) => !isLocked(t.id));
    const at = playable.findIndex((t) => t.id === id);
    const rotated = at > 0 ? [...playable.slice(at), ...playable.slice(0, at)] : playable;
    const dealt = oneTopic ? rotated.slice(0, 1) : rotated;
    setOrder(dealt);
    setIndex(0);
    setScreen("room");
    // The camera prompt and the first line both need this click; the voice
    // is started first so the reader is not left in silence behind the
    // permission dialog.
    void ask(dealt[0]!, true);
    await cam.open();
  };

  /**
   * A shadowing run, counted in.
   *
   * The model starts talking the moment it plays, and a reader whose eyes are
   * still on the button misses the first phrase and spends the run catching
   * up. Three beats give them time to look at the words on their own face.
   * `runRef` is the same stale-guard as `lineRef`: stopping or moving on mid
   * count must not start the voice a second later.
   */
  const runRef = useRef(0);
  const [count, setCount] = useState<number | null>(null);

  const cancelRun = () => {
    runRef.current++;
    setCount(null);
    voice.stop();
  };

  const shadow = async () => {
    silence();
    cancelRun();
    setPhase("shadow");
    const id = runRef.current;
    for (const n of [3, 2, 1]) {
      setCount(n);
      await new Promise((r) => setTimeout(r, 700));
      if (runRef.current !== id) return;
    }
    setCount(null);
    setStats((s) => ({ ...s, shadows: s.shadows + 1 }));
    await voice.play();
  };

  const ownTurn = async () => {
    cancelRun();
    cam.clearTake();
    setPhase("own");
    if (await say(OWN_WORDS_LINE)) record();
  };

  const filed = (secs: number) => {
    markTopicDone(turn.id);
    setStats((s) => ({ ...s, answers: s.answers + 1, seconds: s.seconds + secs }));
    setPhase("review");
    // What an examiner says the moment an answer ends — the room otherwise
    // goes silent on the reader, which is the part that feels like a machine.
    void say(THANK_YOU_LINE);
  };
  const record = () => cam.record(ANSWER_CAP, filed);
  const finishAnswer = () => {
    if (cam.recording) filed(cam.stop());
  };

  const next = () => {
    cancelRun();
    cam.clearTake();
    if (index + 1 >= order.length) {
      silence();
      if (onFinish) onFinish(stats);
      else setScreen("done");
      return;
    }
    const t = order[(index + 1) % order.length]!;
    setIndex((i) => i + 1);
    void ask(t, true);
  };


  if (screen === "brief") {
    const camOn = cam.status === "live" || cam.status === "audio-only";
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        {/* The lobby: the call before it starts. The same two tiles the room
            uses, so pressing Start changes what happens on them, not the
            screen — and the camera is switched on inside the tile it will
            fill, rather than by a button in a paragraph about it. */}
        <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-8 px-4 py-8 sm:gap-10">
          <div className="grid grid-cols-2 gap-2 sm:gap-4">
            <Tile label="Examiner" speaking={false}>
              <ExaminerAvatar talking={false} listening={camOn} />
            </Tile>

            {camOn ? (
              <YouTile cam={cam} reviewing={false} />
            ) : (
              <Tile label="You" speaking={false}>
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-4 text-center text-white/75">
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/10 sm:h-20 sm:w-20">
                    {cam.status === "denied" ? <VideoCameraSlash size={30} /> : <User size={32} weight="fill" />}
                  </span>
                  {cam.status === "denied" ? (
                    <span className="text-xs">Camera blocked. Allow it in your browser settings.</span>
                  ) : (
                    <button
                      type="button"
                      className={GHOST}
                      onClick={() => void cam.open()}
                      disabled={cam.status === "opening"}
                    >
                      <VideoCamera size={14} weight="bold" />
                      {cam.status === "opening" ? (
                        "Asking…"
                      ) : (
                        <>
                          <span className="sm:hidden">Camera</span>
                          <span className="hidden sm:inline">Turn on camera</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
                <span className="pointer-events-none absolute right-2 top-2 z-20 inline-flex items-center gap-1 rounded-md bg-black/45 px-2 py-1 text-[11px] font-semibold text-white/85 backdrop-blur-sm">
                  <LockSimple size={11} weight="bold" /> Stays on this device
                </span>
              </Tile>
            )}
          </div>

          <div className="mx-auto w-full max-w-md space-y-5">
            <h2 className="text-center text-2xl font-semibold tracking-tight">Ready to join?</h2>
            {turns.length === 1 ? (
              // The Challenge sends the day's one topic: nothing to deal, so
              // the reel would spin over a single row. Name it and start.
              <div className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">Today&apos;s topic</p>
                <div className="flex h-[44px] items-center rounded-xl border border-border bg-background/60 px-4 text-sm font-semibold">
                  {turns[0]!.topic}
                </div>
                <button type="button" className={ACTION} onClick={() => void start(turns[0]!.id)}>
                  Start <ArrowRight size={16} weight="bold" />
                </button>
              </div>
            ) : (
              <TopicReel
                items={turns.map((t) => ({
                  id: t.id,
                  title: t.topic,
                  meta: <AccessBadge locked={isLocked(t.id)} isFree={freeIds.has(t.id)} />,
                  locked: isLocked(t.id),
                }))}
                done={done}
                autoDeal={autoDeal}
                onStart={(id) => void start(id)}
              />
            )}
          </div>
        </div>
      </div>
    );
  }

  if (screen === "done") {
    return (
      <Receipt
        kind={kind}
        title={stats.answers === order.length ? `${order.length === 1 ? "One answer" : `${order.length} answers`}, out loud` : `${stats.answers} of ${order.length} answered`}
        note="Tomorrow, try each question before you read the model. That is the test."
        record={{
          score: { correct: stats.answers, outOf: order.length, unit: "answers" },
          durationSeconds: stats.seconds,
          worked: stats.answers > 0,
          details: { round: "examiner-room", shadows: stats.shadows },
        }}
        stats={
          <>
            <Stat label="Answered" value={`${stats.answers}/${order.length}`} tone={stats.answers === order.length ? "good" : "plain"} />
            <Stat label="Shadowed" value={stats.shadows} hint="times with the model" />
            <Stat label="Speaking" value={formatClock(stats.seconds)} hint="in your own words" />
          </>
        }
        onAgain={() => {
          setStats({ shadows: 0, answers: 0, seconds: 0 });
          setAutoDeal(true);
          setScreen("brief");
        }}
      />
    );
  }

  const listening = voice.playing || cam.recording;
  const reviewing = phase === "review" && cam.take;
  /**
   * The whole model answer, on the reader's tile, when they are reading it
   * rather than speaking over it: in Read, and between shadowing runs.
   */
  const answerCard = phase === "read" || (phase === "shadow" && !voice.playing && count === null);
  /**
   * Her tile always carries the question — it is what the reader is
   * answering at every step — and swaps to her live line while she speaks.
   */
  const examinerLine = talking ? line : turn.question;

  const room = (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <div className="mx-auto flex w-full max-w-[112rem] flex-1 flex-col justify-center gap-3 px-2 py-2 sm:gap-4 sm:px-4 sm:py-4">
          {/* Two tiles, side by side, for the whole turn. The reader's tile
              used to take the stage from Shadow on with the examiner in a
              corner window; it read as a different screen, and the call
              should look like the same call from the first question to the
              last. */}
          <div className="mx-auto grid w-full grid-cols-2 gap-2 sm:gap-4 md:max-w-[min(112rem,calc((100dvh-12.5rem)*2.72))]">
            <Tile label="Examiner" speaking={talking}>
              <ExaminerAvatar talking={talking} listening={listening} notes={answerCard} word={spokenTo} />
              {order.length > 1 && (
                <span className="absolute left-2 top-2 z-20 rounded-md bg-black/45 px-2 py-1 font-mono text-[11px] font-semibold text-white backdrop-blur-sm sm:left-3 sm:top-3">
                  {index + 1} / {order.length}
                </span>
              )}
              {/* Her words as subtitles on her own tile, the same bar the
                  reader's tile carries while they shadow — each side of the
                  call prints what is being said on that side. */}
              <ExaminerSubtitles text={examinerLine} spokenTo={talking ? spokenTo : Infinity} />
            </Tile>

            <YouTile
              cam={cam}
              reviewing={Boolean(reviewing)}
              captioning={phase === "shadow" && (voice.playing || count !== null)}
              carded={answerCard}
            >
              {answerCard && (
                <AnswerCard
                  tokens={tokens}
                  marked={marked}
                  at={voice.playing ? voice.at : -1}
                  done={voice.at >= tokens.length}
                />
              )}
              {phase === "shadow" && (
                <Subtitles
                  tokens={tokens}
                  marked={marked}
                  at={voice.at}
                  playing={voice.playing}
                  counting={count !== null}
                />
              )}
              {count !== null && (
                <span
                  key={count}
                  className="ex-count absolute inset-x-0 top-[14%] z-30 flex justify-center text-6xl sm:text-7xl font-bold text-white [text-shadow:0_4px_24px_rgb(0_0_0/0.5)]"
                  aria-live="assertive"
                >
                  {count}
                </span>
              )}
            </YouTile>
          </div>

          <Panel
            phase={phase}
            tokens={tokens}
            marked={marked}
            voiceAt={voice.at}
            voicePlaying={voice.playing}
            take={cam.take}
          />
          {voice.error && <p className="text-center text-sm text-coral">{voice.error}</p>}
        </div>
      </div>

      <RoomBand
        phase={phase}
        talking={talking}
        voicePlaying={voice.playing || count !== null}
        voiceDone={voice.at >= tokens.length}
        recording={cam.recording}
        seconds={cam.seconds}
        canRecord={cam.status === "live" || cam.status === "audio-only"}
        last={index + 1 >= order.length}
        onRepeat={() => void ask(turn, false)}
        onSkipAsk={() => {
          silence();
          setPhase("read");
        }}
        onListen={() => (voice.playing ? voice.stop() : void voice.play())}
        onShadow={() => void shadow()}
        onStopShadow={cancelRun}
        onOwn={() => void ownTurn()}
        onRecord={record}
        onFinishAnswer={finishAnswer}
        onNext={next}
      />
    </div>
  );

  if (!immersive) return room;
  // Portalled to <body>: a fixed layer inside the Challenge's pane would be
  // clipped by any transformed ancestor, and it has to sit above the app rail.
  return createPortal(
    <div className="fixed inset-0 z-[90] flex flex-col bg-background">
      {onLeave && (
        <button
          type="button"
          onClick={() => {
            silence();
            cancelRun();
            onLeave();
          }}
          aria-label="Leave the room"
          className="absolute left-3 top-3 z-10 grid h-10 w-10 place-items-center rounded-full bg-white/90 text-foreground shadow-sm ring-1 ring-black/[0.06] transition-colors hover:bg-white"
        >
          <X size={18} weight="bold" />
        </button>
      )}
      {room}
    </div>,
    document.body,
  );
}

/* ─── Layout pieces ──────────────────────────────────────────────────── */

/** One side of the call: a dark rounded frame, a name chip, a ring on whoever is talking. */
function Tile({
  label,
  speaking,
  children,
  className,
  tileRef,
  labelClass,
}: {
  label: string | null;
  labelClass?: string;
  speaking: boolean;
  children: React.ReactNode;
  className?: string;
  tileRef?: React.Ref<HTMLDivElement>;
}) {
  return (
    <div
      ref={tileRef}
      className={cn(
        "relative aspect-[3/4] overflow-hidden rounded-2xl bg-[#1b2130] shadow-[0_1px_3px_rgb(15_23_42/0.08),0_12px_32px_-12px_rgb(15_23_42/0.25)] ring-2 ring-transparent transition-shadow duration-300 sm:aspect-[4/3] sm:rounded-[22px]",
        speaking && "ring-module-speaking shadow-[0_0_32px_rgb(16_185_129/0.35)]",
        className,
      )}
    >
      {children}
      {label && <span className={cn("pointer-events-none absolute bottom-2 left-2 z-20 inline-flex items-center gap-1.5 rounded-md bg-black/50 px-2 py-1 text-[11px] font-semibold text-white backdrop-blur-sm", labelClass)}>
        {speaking && <Bars />}
        {label}
      </span>}
    </div>
  );
}

/** Three bars that bounce while a tile's person is speaking — the call app's own tell. */
function Bars() {
  return (
    <span className="flex h-2.5 items-end gap-[2px]" aria-hidden>
      {[0, 150, 300].map((d) => (
        <span
          key={d}
          className="w-[2px] animate-pulse rounded-full bg-module-speaking"
          style={{ height: "100%", animationDelay: `${d}ms`, animationDuration: "700ms" }}
        />
      ))}
    </span>
  );
}

function YouTile({
  cam,
  reviewing,
  captioning,
  carded,
  children,
}: {
  cam: ReturnType<typeof useCamera>;
  reviewing: boolean;
  /** Subtitles own the foot of the tile; the name chip steps aside. */
  captioning?: boolean;
  /** The answer card owns it from a laptop up (a phone has no card). */
  carded?: boolean;
  children?: React.ReactNode;
}) {
  const tileRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const { stream, levelRef, status } = cam;

  useEffect(() => {
    const v = videoRef.current;
    if (v && stream && v.srcObject !== stream) v.srcObject = stream;
  }, [stream, reviewing]);

  // The ring is the mic, written straight to a CSS variable each frame.
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      tileRef.current?.style.setProperty("--lvl", levelRef.current.toFixed(3));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [levelRef]);

  const hasVideo = status === "live";

  return (
    <Tile label={captioning ? null : "You"} labelClass={carded ? "sm:hidden" : undefined} speaking={false} tileRef={tileRef}>
      {reviewing && cam.take?.video ? (
        <TakePlayer url={cam.take.url} />
      ) : hasVideo ? (
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          className="absolute inset-0 h-full w-full -scale-x-100 object-cover"
        />
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white/70">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/10 sm:h-20 sm:w-20">
            {status === "denied" ? <VideoCameraSlash size={30} /> : <User size={32} weight="fill" />}
          </span>
          <span className="px-4 text-center text-xs">
            {status === "opening"
              ? "Starting camera…"
              : status === "denied"
                ? "Camera and mic are off. You can still read and listen."
                : status === "audio-only"
                  ? "Camera off"
                  : null}
          </span>
        </div>
      )}

      <span className="ex-you-ring pointer-events-none absolute inset-0 z-10 rounded-2xl sm:rounded-[22px]" aria-hidden />

      {cam.recording && (
        <span className="absolute left-2 top-2 z-20 inline-flex items-center gap-1.5 rounded-md bg-black/55 px-2 py-1 font-mono text-[11px] font-semibold text-white">
          <span className="h-2 w-2 animate-pulse rounded-full bg-coral" /> REC {formatClock(cam.seconds)}
        </span>
      )}
      {children}
    </Tile>
  );
}

/** The reader's own take, mirrored like the live preview so it looks like the face they just watched. */
function TakePlayer({ url }: { url: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const toggle = () => {
    const v = ref.current;
    if (!v) return;
    if (v.paused) void v.play();
    else v.pause();
  };
  return (
    <>
      <video
        ref={ref}
        src={url}
        playsInline
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        className="absolute inset-0 h-full w-full -scale-x-100 object-cover"
      />
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? "Pause your answer" : "Play your answer"}
        className={cn(
          "absolute inset-0 z-20 flex items-center justify-center transition-opacity",
          playing ? "opacity-0 hover:opacity-100" : "bg-black/25",
        )}
      >
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/90 text-foreground shadow-lg">
          {playing ? <Pause size={24} weight="fill" /> : <Play size={24} weight="fill" className="translate-x-0.5" />}
        </span>
      </button>
    </>
  );
}

/**
 * The model answer as subtitles along the foot of the reader's tile.
 *
 * It was a teleprompter — the whole paragraph over the lower half of the
 * camera — and on a real laptop that put four lines of text across the
 * reader's face, which is the one thing this screen exists to show them. So
 * it is cut the way film subtitles are: the phrase being spoken, one line,
 * in a dark pill at the bottom edge, and the next phrase small beneath it so
 * the eye knows what is coming. Phrase breaks are the script's own
 * punctuation (`chunks`), because that is where a speaker breathes.
 *
 * Before the model starts (the countdown) it shows the first phrase, so the
 * reader's eyes are already in place; once the run ends it clears, and the
 * whole answer is back in the panel below.
 */
function Subtitles({
  tokens,
  marked,
  at,
  playing,
  counting,
}: {
  tokens: Token[];
  marked: Set<number>;
  at: number;
  playing: boolean;
  counting: boolean;
}) {
  const parts = useMemo(() => chunks(tokens), [tokens]);
  if (!playing && !counting) return null;
  const k = playing ? Math.max(0, parts.findIndex(([a, b]) => at >= a && at <= b)) : 0;
  const [a, b] = parts[k]!;
  const upNext = parts[k + 1];
  return (
    <SubtitleBar small next={upNext && tokens.slice(upNext[0], upNext[1] + 1).map((t) => t.text).join(" ")}>
        {tokens.slice(a, b + 1).map((t, j) => {
          const i = a + j;
          return (
            <span
              key={i}
              className={cn(
                "rounded px-[0.12em] transition-colors duration-100",
                marked.has(i) && "text-emerald-300",
                playing && i < at && "text-white/55",
                playing && i === at && "bg-module-speaking text-white",
              )}
            >
              {t.text}{" "}
            </span>
          );
        })}
    </SubtitleBar>
  );
}

/**
 * The model answer in small type across the foot of the reader's tile.
 *
 * Read on their own screen rather than in a box under the call, so the
 * reader is already looking at themselves when they start to say it. Small
 * and pinned to the bottom edge, where a webcam frame is shoulders rather
 * than face, and it scrolls inside itself if a long answer outgrows it.
 * Listen lights the words up in here the same way the subtitles do.
 *
 * Laptop widths only. On a phone the tile is half the screen wide, and sixty
 * words at a readable size would cover it; the panel below keeps the answer
 * there.
 */
function AnswerCard({
  tokens,
  marked,
  at,
  done,
}: {
  tokens: Token[];
  marked: Set<number>;
  at: number;
  done: boolean;
}) {
  const following = at >= 0 && !done;
  return (
    <div className="absolute inset-x-3 bottom-3 z-20 hidden max-h-[46%] overflow-y-auto rounded-xl bg-black/60 px-4 py-3 text-[13px] font-medium leading-relaxed text-white/95 backdrop-blur-md sm:block lg:inset-x-4 lg:bottom-4 lg:px-5 lg:text-[15px]">
      {tokens.map((t, i) => (
        <span
          key={i}
          className={cn(
            "rounded px-[0.1em] transition-colors duration-100",
            marked.has(i) && "font-semibold text-emerald-300",
            following && i < at && "text-white/50",
            following && i === at && "bg-module-speaking text-white",
          )}
        >
          {t.text}{" "}
        </span>
      ))}
    </div>
  );
}

/**
 * The subtitle bar both tiles share: the line being said in a dark pill at
 * the foot of the tile, and what comes next small beneath it. One component
 * so the examiner's side and the reader's side cannot drift into two styles.
 */
function SubtitleBar({
  children,
  next,
  small,
}: {
  children: React.ReactNode;
  next?: string;
  /** The reader's side: smaller type, so the words sit under the face rather than across it. */
  small?: boolean;
}) {
  return (
    <div
      className={cn(
        "pointer-events-none absolute inset-x-0 z-20 flex flex-col items-center gap-1.5 px-2 sm:bottom-11 sm:px-4",
        // The reader's name chip steps aside while subtitles run, so on a
        // phone the small bar can take the very foot of the tile.
        small ? "bottom-2" : "bottom-9",
      )}
    >
      <p
        className={cn(
          "max-w-full rounded-xl bg-black/65 px-3 py-1.5 text-center font-semibold leading-snug text-white backdrop-blur-md sm:px-4",
          small ? "text-[11px] sm:text-[15px] lg:text-[17px]" : "text-[14px] sm:py-2 sm:text-[19px] lg:text-[22px]",
        )}
      >
        {children}
      </p>
      {next && (
        <p className="max-w-full truncate rounded-lg bg-black/40 px-3 py-0.5 text-center text-[11px] font-medium text-white/75 backdrop-blur-sm sm:text-[13px]">
          {next}
        </p>
      )}
    </div>
  );
}

/**
 * The examiner's line as subtitles, a sentence at a time — the lead-in, then
 * the question. Words she has not reached yet sit dim rather than hidden, so
 * a browser voice that fires no word events still shows the whole sentence.
 * Once she has finished, the last sentence (the question) stays up.
 */
function ExaminerSubtitles({ text, spokenTo }: { text: string; spokenTo: number }) {
  const sentences = useMemo(() => {
    const out: { text: string; start: number }[] = [];
    for (const m of text.matchAll(/[^.?!]+[.?!]*/g)) {
      if (m[0].trim()) out.push({ text: m[0].trim(), start: (m.index ?? 0) + m[0].search(/\S/) });
    }
    return out;
  }, [text]);
  if (sentences.length === 0) return null;
  let k = sentences.length - 1;
  if (spokenTo < Infinity) {
    k = 0;
    sentences.forEach((x, i) => {
      if (x.start <= spokenTo) k = i;
    });
  }
  const current = sentences[k]!;
  const next = sentences[k + 1];
  return (
    <SubtitleBar next={next?.text}>
      {tokenize(current.text).map((t, i) => (
        <span
          key={i}
          className={cn(
            "transition-opacity duration-150",
            current.start + t.start > spokenTo ? "opacity-45" : "opacity-100",
          )}
        >
          {t.text}{" "}
        </span>
      ))}
    </SubtitleBar>
  );
}

/* ─── The panel under the tiles ─────────────────────────────────────── */

function Panel({
  phase,
  tokens,
  marked,
  voiceAt,
  voicePlaying,
  take,
}: {
  phase: Phase;
  tokens: Token[];
  marked: Set<number>;
  voiceAt: number;
  voicePlaying: boolean;
  take: { url: string; video: boolean } | null;
}) {
  if (phase === "review") {
    return (
      <div className="mx-auto w-full max-w-2xl space-y-3">
        {take && !take.video && <audio controls src={take.url} className="w-full" />}
        <details className="rounded-xl border border-border/70 bg-background/60 px-4 py-3">
          <summary className="cursor-pointer text-sm font-semibold text-muted hover:text-foreground">
            Compare with the model answer
          </summary>
          <div className="mt-3 text-[16px] leading-[1.85]">
            <Words tokens={tokens} marked={marked} at={-1} />
          </div>
        </details>
      </div>
    );
  }

  // Everything else lives on the two tiles. The one exception is the model
  // answer on a phone, where the reader's tile is too narrow to hold it.
  const reading = phase === "read" || (phase === "shadow" && !voicePlaying);
  if (!reading) return null;
  return (
    <div className="rounded-2xl border border-border bg-surface px-5 py-4 text-[17px] leading-[1.9] tracking-tight sm:hidden">
      <Words tokens={tokens} marked={marked} at={voicePlaying ? voiceAt : -1} done={voiceAt >= tokens.length} />
    </div>
  );
}

/**
 * The model answer, word by word. Phrases are tinted; the word the voice is
 * on is filled; words already spoken fade.
 */
function Words({
  tokens,
  marked,
  at,
  done,
}: {
  tokens: Token[];
  marked: Set<number>;
  at: number;
  done?: boolean;
}) {
  const following = at >= 0 && !done;
  return (
    <p>
      {tokens.map((t, i) => (
        <span
          key={i}
          data-i={i}
          className={cn(
            "mr-[0.28em] inline-block rounded px-0.5 transition-colors duration-100",
            marked.has(i) && "bg-module-speaking/12 font-medium text-foreground",
            following && i < at && "text-foreground/40",
            following && i === at && "bg-module-speaking text-white",
          )}
        >
          {t.text}
        </span>
      ))}
    </p>
  );
}

/* ─── The band ──────────────────────────────────────────────────────── */

function RoomBand(p: {
  phase: Phase;
  talking: boolean;
  voicePlaying: boolean;
  voiceDone: boolean;
  recording: boolean;
  seconds: number;
  canRecord: boolean;
  last: boolean;
  onRepeat: () => void;
  onSkipAsk: () => void;
  onListen: () => void;
  onShadow: () => void;
  onStopShadow: () => void;
  onOwn: () => void;
  onRecord: () => void;
  onFinishAnswer: () => void;
  onNext: () => void;
}) {
  switch (p.phase) {
    case "ask":
      return (
        <Band
          tone="plain"
          body={p.talking ? "The examiner is asking…" : "Ready when you are."}
          action={
            <div className="flex gap-2">
              <button type="button" className={GHOST} onClick={p.onRepeat} disabled={p.talking}>
                <ArrowClockwise size={14} weight="bold" /> Repeat
              </button>
              <button type="button" className={ACTION} onClick={p.onSkipAsk}>
                See a model answer <ArrowRight size={16} weight="bold" />
              </button>
            </div>
          }
        />
      );
    case "read":
      return (
        <Band
          tone="plain"
          body="Read it once. The green phrases are the ones to steal."
          action={
            <div className="flex gap-2">
              <button type="button" className={GHOST} onClick={p.onListen}>
                {p.voicePlaying ? <Stop size={14} weight="fill" /> : <SpeakerHigh size={14} weight="fill" />}
                {p.voicePlaying ? "Stop" : "Listen"}
              </button>
              <button type="button" className={ACTION} onClick={p.onShadow}>
                Shadow it <ArrowRight size={16} weight="bold" />
              </button>
            </div>
          }
        />
      );
    case "shadow":
      return p.voicePlaying ? (
        <Band
          tone="plain"
          body="Say it with her, half a word behind."
          action={
            <button type="button" className={GHOST} onClick={p.onStopShadow}>
              <Stop size={14} weight="fill" /> Stop
            </button>
          }
        />
      ) : (
        <Band
          tone={p.voiceDone ? "right" : "plain"}
          title={p.voiceDone ? "Nice. Once more, or on your own?" : undefined}
          action={
            <div className="flex gap-2">
              <button type="button" className={GHOST} onClick={p.onShadow}>
                <ArrowClockwise size={14} weight="bold" /> Again
              </button>
              <button type="button" className={ACTION} onClick={p.onOwn}>
                My turn <ArrowRight size={16} weight="bold" />
              </button>
            </div>
          }
        />
      );
    case "own":
      return (
        <Band
          tone="plain"
          body={
            p.talking
              ? "The examiner is asking…"
              : p.recording
                ? `Answer in your own words · ${formatClock(p.seconds)} / ${formatClock(ANSWER_CAP)}`
                : p.canRecord
                  ? "Press record and answer."
                  : "Answer out loud, then move on."
          }
          action={
            p.recording ? (
              <button type="button" className={ACTION} onClick={p.onFinishAnswer}>
                <Stop size={14} weight="fill" /> Done
              </button>
            ) : !p.talking && p.canRecord ? (
              <button type="button" className={ACTION} onClick={p.onRecord}>
                Record
              </button>
            ) : !p.talking ? (
              <button type="button" className={ACTION} onClick={p.onNext}>
                {p.last ? "Finish" : "Next question"} <ArrowRight size={16} weight="bold" />
              </button>
            ) : undefined
          }
        />
      );
    case "review":
      return (
        <Band
          tone="right"
          title="Watch it back."
          action={
            <div className="flex gap-2">
              <button type="button" className={GHOST} onClick={p.onOwn}>
                <ArrowClockwise size={14} weight="bold" /> Try again
              </button>
              <button type="button" className={ACTION} onClick={p.onNext}>
                {p.last ? "Finish" : "Next question"} <ArrowRight size={16} weight="bold" />
              </button>
            </div>
          }
        />
      );
  }
}

/* ─── Text helpers ──────────────────────────────────────────────────── */

type Token = { text: string; start: number };

/** Whitespace-separated chunks, the same cut the rendered clip's word times use. */
function tokenize(s: string): Token[] {
  return [...s.matchAll(/\S+/g)].map((m) => ({ text: m[0], start: m.index ?? 0 }));
}

/**
 * The script cut into subtitle phrases, as inclusive token ranges: a break
 * after any token ending in punctuation, and a forced one at nine words so
 * a long clause never wraps to a second line over the reader's face.
 */
function chunks(tokens: Token[]): [number, number][] {
  const out: [number, number][] = [];
  let from = 0;
  tokens.forEach((t, i) => {
    const last = i === tokens.length - 1;
    if (last || /[,.;:?!—]$/.test(t.text) || i - from >= 8) {
      out.push([from, i]);
      from = i + 1;
    }
  });
  return out;
}

/** Indices of the tokens that start inside one of the highlighted phrases. */
function phraseTokens(script: string, tokens: Token[], phrases: string[]): Set<number> {
  const ranges = phrases.flatMap((p) => {
    const at = script.indexOf(p);
    return at < 0 ? [] : [[at, at + p.length] as const];
  });
  const out = new Set<number>();
  tokens.forEach((t, i) => {
    if (ranges.some(([a, b]) => t.start >= a && t.start < b)) out.add(i);
  });
  return out;
}
