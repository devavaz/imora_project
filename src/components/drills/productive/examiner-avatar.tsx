import { cn } from "@/lib/utils";

import "./examiner-room.css";

const SKIN = "#eeba98";
const SKIN_SHADE = "#d9a17c";
const HAIR = "#3a2a24";
const INK = "#2a3a55";
const ACCENT = "#6db802";

/**
 * The examiner, across the desk.
 *
 * Drawn rather than filmed so every question can have her without a shoot,
 * and flat rather than rendered — a pastel office, no gradients, one green
 * mark (the lanyard and badge), the same hand as the drill-card archetypes.
 *
 * She has three states: `talking` while she asks (mouth moves, brows lift, a
 * slight sway), `listening` while the reader speaks (an unhurried nod), and
 * `notes` while the reader reads the model answer (eyes down on her paper,
 * so looking up again reads as "your turn"). The motion lives in
 * `examiner-room.css`, keyed off the root class, so this stays a static
 * drawing a server could render.
 *
 * `word` is the voice's position in her line. When the voice reports words,
 * the mouth opens once per word — re-keyed so the beat restarts — instead of
 * running a loop that has nothing to do with what she says; a voice that
 * reports none leaves it at -1 and the loop stands in.
 *
 * `slice` framing, anchored to the bottom: the same drawing fills a portrait
 * phone tile (the window and shelf crop away) and a landscape laptop one.
 */
export function ExaminerAvatar({
  talking,
  listening,
  notes = false,
  word = -1,
  className,
}: {
  talking: boolean;
  listening: boolean;
  notes?: boolean;
  word?: number;
  className?: string;
}) {
  const synced = talking && word >= 0 && Number.isFinite(word);
  return (
    <svg
      viewBox="0 0 400 300"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      focusable="false"
      className={cn(
        "h-full w-full",
        talking ? "is-talking" : listening ? "is-listening" : notes && "is-notes",
        synced && "is-synced",
        className,
      )}
    >
      {/* The room. */}
      <rect width="400" height="300" fill="#ede4d6" />
      <rect y="200" width="400" height="100" fill="#e6dccb" />

      <rect x="30" y="36" width="104" height="124" rx="6" fill="#f7f3ec" />
      <rect x="38" y="44" width="88" height="108" rx="3" fill="#cfe3ee" />
      <ellipse cx="104" cy="70" rx="16" ry="6" fill="#ffffff" opacity="0.8" />
      <ellipse cx="62" cy="112" rx="12" ry="4.5" fill="#ffffff" opacity="0.6" />
      <rect x="80" y="44" width="4" height="108" fill="#f7f3ec" />
      <rect x="38" y="96" width="88" height="4" fill="#f7f3ec" />
      <rect x="24" y="158" width="116" height="8" rx="3" fill="#f7f3ec" />

      <rect x="280" y="86" width="96" height="6" rx="2" fill="#b98d64" />
      <rect x="286" y="52" width="10" height="34" rx="1.5" fill={INK} />
      <rect x="298" y="58" width="8" height="28" rx="1.5" fill="#9bb38a" />
      <rect x="308" y="48" width="12" height="38" rx="1.5" fill="#c96f53" />
      <rect x="322" y="56" width="9" height="30" rx="1.5" fill="#e0b95a" />
      <rect x="338" y="58" width="9" height="30" rx="1.5" fill="#7d93b5" transform="rotate(14 342 88)" />
      <rect x="280" y="150" width="96" height="6" rx="2" fill="#b98d64" />
      <ellipse cx="297" cy="122" rx="9" ry="5" fill="#8fb07a" transform="rotate(-35 297 122)" />
      <ellipse cx="309" cy="120" rx="9" ry="5" fill="#7ea46a" transform="rotate(30 309 120)" />
      <ellipse cx="303" cy="113" rx="4.5" ry="8" fill="#8fb07a" />
      <rect x="292" y="128" width="22" height="22" rx="3" fill="#c96f53" />
      <rect x="330" y="142" width="38" height="8" rx="1.5" fill={INK} />
      <rect x="333" y="135" width="32" height="7" rx="1.5" fill="#e0b95a" />

      {/* Her. Hair first — the bob sits behind the face. */}
      <path
        d="M142 150 C138 92 168 70 200 70 C232 70 262 92 258 150 C258 176 250 196 240 204 L160 204 C150 196 142 176 142 150 Z"
        fill={HAIR}
      />
      <path d="M184 176 L184 214 C190 222 210 222 216 214 L216 176 Z" fill={SKIN_SHADE} />

      <g className="ex-body">
        <path d="M100 300 C104 246 140 218 200 214 C260 218 296 246 300 300 Z" fill="#33456a" />
        <path d="M176 216 L200 268 L224 216 C216 213 184 213 176 216 Z" fill="#f5f1e8" />
        <path d="M176 216 L200 268 L180 262 L162 226 Z" fill="#2a3a5a" />
        <path d="M224 216 L200 268 L220 262 L238 226 Z" fill="#2a3a5a" />
        <path d="M188 218 Q208 238 234 236" stroke={ACCENT} strokeWidth="2.2" fill="none" strokeLinecap="round" />
        <path d="M213 217 Q226 226 234 236" stroke={ACCENT} strokeWidth="2.2" fill="none" strokeLinecap="round" />
        <rect x="224" y="234" width="21" height="26" rx="3" fill="#ffffff" />
        <rect x="224" y="234" width="21" height="6" rx="2" fill={ACCENT} />
        <rect x="228" y="245" width="13" height="2.2" rx="1.1" fill="#c7cdd8" />
        <rect x="228" y="250" width="9" height="2.2" rx="1.1" fill="#c7cdd8" />
      </g>

      <g className="ex-head">
        <ellipse cx="156" cy="142" rx="7" ry="11" fill={SKIN_SHADE} />
        <ellipse cx="244" cy="142" rx="7" ry="11" fill={SKIN_SHADE} />
        <ellipse cx="200" cy="138" rx="44" ry="52" fill={SKIN} />
        <path
          d="M156 128 C154 92 176 76 202 76 C230 76 248 96 246 130 C236 110 220 100 200 102 C184 104 168 114 156 128 Z"
          fill={HAIR}
        />

        <g className="ex-brows" stroke={HAIR} strokeWidth="3" strokeLinecap="round" fill="none">
          <path d="M172 117 Q182 111 192 116" />
          <path d="M208 116 Q218 111 228 117" />
        </g>

        <g className="ex-gaze">
          <g className="ex-eyes">
            <circle cx="182" cy="136" r="4.2" fill="#2b2230" />
            <circle cx="218" cy="136" r="4.2" fill="#2b2230" />
            <circle cx="183.4" cy="134.6" r="1.2" fill="#ffffff" />
            <circle cx="219.4" cy="134.6" r="1.2" fill="#ffffff" />
          </g>
        </g>

        <g stroke={INK} strokeWidth="2.4" fill="none" strokeLinecap="round">
          <rect x="167" y="125" width="30" height="22" rx="8" fill="#ffffff" fillOpacity="0.14" />
          <rect x="203" y="125" width="30" height="22" rx="8" fill="#ffffff" fillOpacity="0.14" />
          <path d="M197 134 Q200 131 203 134" />
          <path d="M167 132 L157 136" />
          <path d="M233 132 L243 136" />
        </g>

        <path d="M200 142 Q195 155 201 158" stroke="#c98b6c" strokeWidth="2" strokeLinecap="round" fill="none" />
        <circle cx="175" cy="158" r="7" fill="#e98f7d" opacity="0.25" />
        <circle cx="225" cy="158" r="7" fill="#e98f7d" opacity="0.25" />

        <path
          className="ex-mouth-closed"
          d="M189 170 Q200 178 211 170"
          stroke="#8a3f3f"
          strokeWidth="2.6"
          strokeLinecap="round"
          fill="none"
        />
        <g key={synced ? word : "loop"} className="ex-mouth-open">
          <ellipse cx="200" cy="172" rx="8.5" ry="6" fill="#7a3336" />
          <ellipse cx="200" cy="175" rx="5" ry="2.4" fill="#d9707a" />
        </g>
      </g>

      {/* The desk between you. */}
      <rect y="262" width="400" height="6" fill="#d8b48f" />
      <rect y="266" width="400" height="34" fill="#c79f78" />
      <g transform="rotate(-6 140 281)">
        <rect x="112" y="270" width="56" height="22" rx="2" fill="#fbfaf6" />
        <rect x="118" y="275" width="36" height="2" rx="1" fill="#d6d9e0" />
        <rect x="118" y="280" width="42" height="2" rx="1" fill="#d6d9e0" />
        <rect x="118" y="285" width="28" height="2" rx="1" fill="#d6d9e0" />
      </g>
      <rect x="176" y="276" width="40" height="3.5" rx="1.75" fill={INK} transform="rotate(-14 196 278)" />
      <path d="M258 292 L268 271 L352 271 L362 292 Z" fill={INK} />
      <text
        x="310"
        y="285.5"
        textAnchor="middle"
        fontSize="9"
        fontWeight="700"
        letterSpacing="1.8"
        fill="#f5f1e8"
        fontFamily="ui-sans-serif, system-ui, sans-serif"
      >
        EXAMINER
      </text>
    </svg>
  );
}
