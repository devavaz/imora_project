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

        {/* Readability veil over the sky (matches the site's top gradient) */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: 400,
            display: "flex",
            background:
              "linear-gradient(to bottom, rgba(6,46,101,0.55) 0%, rgba(6,46,101,0.2) 45%, rgba(6,46,101,0) 100%)",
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
            top: 132,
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
              flexWrap: "wrap",
              justifyContent: "center",
              alignItems: "baseline",
              fontSize: 86,
              fontWeight: 800,
              lineHeight: 1.04,
              letterSpacing: -2.5,
              color: "#ffffff",
              textShadow: "0 3px 28px rgba(7,42,28,0.45)",
            }}
          >
            Your IELTS opens the{" "}
            <span
              style={{
                color: "#2ecc71",
                fontStyle: "italic",
                fontWeight: 800,
                marginLeft: 20,
              }}
            >
              world
            </span>
            <span style={{ color: "#ffffff" }}>.</span>
          </div>

          <div
            style={{
              display: "flex",
              marginTop: 30,
              maxWidth: 860,
              padding: "16px 30px",
              borderRadius: 999,
              background: "rgba(3,80,150,0.30)",
              fontSize: 25,
              fontWeight: 500,
              lineHeight: 1.3,
              color: "#ffffff",
              textShadow: "0 1px 10px rgba(3,60,120,0.5)",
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
