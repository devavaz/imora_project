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
          fontFamily: "sans-serif",
        }}
      >
        {/* Hero background */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={heroSrc}
          width={1200}
          height={630}
          style={{ width: 1200, height: 630, objectFit: "cover" }}
          alt=""
        />

        {/* Legibility scrim — darker toward the bottom where the text sits */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            background:
              "linear-gradient(to top, rgba(6,40,25,0.88) 0%, rgba(6,40,25,0.55) 40%, rgba(6,40,25,0.10) 70%, rgba(6,40,25,0) 100%)",
          }}
        />

        {/* Brand — top-left */}
        <div
          style={{
            position: "absolute",
            top: 44,
            left: 56,
            display: "flex",
            alignItems: "center",
            gap: 14,
          }}
        >
          <div
            style={{
              width: 60,
              height: 60,
              borderRadius: 16,
              background: "linear-gradient(135deg, #6366f1, #4f46e5)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 32,
              fontWeight: 900,
              color: "#fff",
            }}
          >
            9
          </div>
          <span
            style={{
              fontSize: 44,
              fontWeight: 900,
              color: "#ffffff",
              letterSpacing: -1.5,
              textShadow: "0 2px 12px rgba(6,40,25,0.6)",
            }}
          >
            Get9
          </span>
        </div>

        {/* Hero heading + subtitle — bottom-left, over the lawn */}
        <div
          style={{
            position: "absolute",
            left: 56,
            right: 56,
            bottom: 56,
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "baseline",
              fontSize: 82,
              fontWeight: 800,
              lineHeight: 1.02,
              letterSpacing: -2.5,
              color: "#ffffff",
              textShadow: "0 3px 28px rgba(7,42,28,0.5)",
            }}
          >
            Your IELTS opens the{" "}
            <span
              style={{
                color: "#2ecc71",
                fontStyle: "italic",
                fontWeight: 800,
                marginLeft: 18,
              }}
            >
              world
            </span>
            <span style={{ color: "#ffffff" }}>.</span>
          </div>

          <div
            style={{
              marginTop: 22,
              maxWidth: 900,
              fontSize: 27,
              fontWeight: 500,
              lineHeight: 1.35,
              color: "#e6f5ec",
              textShadow: "0 1px 12px rgba(3,60,120,0.5)",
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
