import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

// Read the hero background from disk (Node runtime) so the shared link preview
// matches the site's actual hero, not a generic generated card.
export const runtime = "nodejs";
export const alt = "Get9 — Your IELTS opens the world";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OgImage() {
  const heroBytes = await readFile(join(process.cwd(), "public", "newhero.png"));
  const heroSrc = `data:image/png;base64,${heroBytes.toString("base64")}`;

  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          width: 1200,
          height: 630,
          position: "relative",
          overflow: "hidden",
          fontFamily: "sans-serif",
        }}
      >
        {/* Hero background — bottom-anchored, mirroring the site's object-bottom.
            newhero.png is 1920x1280 (3:2); scaled to width 1200 → height 800 with
            no distortion, pinned to the bottom so the park/skyline stay in frame. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={heroSrc}
          width={1200}
          height={800}
          style={{ position: "absolute", left: 0, bottom: 0, width: 1200, height: 800 }}
          alt=""
        />

        {/* Strong readability scrim over the top ~60% where the text sits,
            fading into the scenic park below so the illustration still shows. */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            background:
              "linear-gradient(to bottom, rgba(3,22,48,0.86) 0%, rgba(3,22,48,0.72) 32%, rgba(3,22,48,0.48) 52%, rgba(3,22,48,0.14) 68%, rgba(3,22,48,0) 80%)",
          }}
        />

        {/* Brand — top-left, like the navbar wordmark */}
        <div
          style={{
            position: "absolute",
            top: 40,
            left: 52,
            display: "flex",
            alignItems: "center",
            gap: 12,
          }}
        >
          <div
            style={{
              width: 50,
              height: 50,
              borderRadius: 14,
              background: "linear-gradient(135deg, #6366f1, #4f46e5)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 27,
              fontWeight: 900,
              color: "#fff",
            }}
          >
            9
          </div>
          <span
            style={{
              fontSize: 36,
              fontWeight: 900,
              color: "#ffffff",
              letterSpacing: -1.2,
              textShadow: "0 2px 12px rgba(6,46,101,0.6)",
            }}
          >
            Get9
          </span>
        </div>

        {/* Centered hero heading + subtitle, in the upper third over the sky */}
        <div
          style={{
            position: "absolute",
            top: 84,
            left: 60,
            right: 60,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            textAlign: "center",
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              fontSize: 84,
              fontWeight: 800,
              lineHeight: 1.05,
              letterSpacing: -2.5,
              color: "#ffffff",
              textShadow: "0 2px 6px rgba(0,0,0,0.6), 0 6px 34px rgba(0,0,0,0.5)",
            }}
          >
            <div style={{ display: "flex" }}>Your IELTS opens</div>
            <div style={{ display: "flex", alignItems: "baseline" }}>
              the{" "}
              <span
                style={{
                  color: "#4ade80",
                  fontStyle: "italic",
                  fontWeight: 800,
                  marginLeft: 20,
                  textShadow: "0 2px 8px rgba(0,0,0,0.55)",
                }}
              >
                world
              </span>
              <span style={{ color: "#ffffff" }}>.</span>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              marginTop: 40,
              maxWidth: 880,
              padding: "18px 34px",
              borderRadius: 22,
              background: "rgba(3,18,40,0.52)",
              border: "1px solid rgba(255,255,255,0.14)",
              fontSize: 26,
              fontWeight: 500,
              lineHeight: 1.32,
              color: "#eaf3ff",
              textShadow: "0 1px 6px rgba(0,0,0,0.5)",
            }}
          >
            200+ real Cambridge mocks, 2,700+ adaptive drills and AI that marks
            all four skills against the official band descriptors.
          </div>
        </div>
      </div>
    ),
    { ...size },
  );
}
