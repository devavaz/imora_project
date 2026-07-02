import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "Get9 — Master IELTS by Doing";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const SKILLS = ["Listening", "Reading", "Writing", "Speaking"];

export default function OgImage() {
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          width: 1200,
          height: 630,
          background: "linear-gradient(135deg, #0f172a 0%, #1e293b 60%, #0f172a 100%)",
          alignItems: "center",
          justifyContent: "center",
          flexDirection: "column",
          fontFamily: "sans-serif",
          position: "relative",
        }}
      >
        {/* Decorative accent circle */}
        <div
          style={{
            position: "absolute",
            top: -120,
            right: -120,
            width: 500,
            height: 500,
            borderRadius: "50%",
            background: "rgba(99,102,241,0.12)",
            display: "flex",
          }}
        />
        <div
          style={{
            position: "absolute",
            bottom: -80,
            left: -80,
            width: 360,
            height: 360,
            borderRadius: "50%",
            background: "rgba(34,197,94,0.08)",
            display: "flex",
          }}
        />

        {/* Logo + brand */}
        <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 32 }}>
          <div
            style={{
              width: 72,
              height: 72,
              borderRadius: 20,
              background: "linear-gradient(135deg, #6366f1, #4f46e5)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 38,
              fontWeight: 900,
              color: "#fff",
            }}
          >
            9
          </div>
          <span style={{ fontSize: 64, fontWeight: 900, color: "#f8fafc", letterSpacing: -2 }}>
            Get9
          </span>
        </div>

        {/* Tagline */}
        <div
          style={{
            fontSize: 36,
            fontWeight: 600,
            color: "#94a3b8",
            marginBottom: 48,
            letterSpacing: -0.5,
          }}
        >
          Master IELTS by Doing
        </div>

        {/* Skill pills */}
        <div style={{ display: "flex", gap: 16 }}>
          {SKILLS.map((skill) => (
            <div
              key={skill}
              style={{
                background: "rgba(255,255,255,0.07)",
                border: "1px solid rgba(255,255,255,0.12)",
                borderRadius: 12,
                padding: "10px 24px",
                color: "#e2e8f0",
                fontSize: 22,
                fontWeight: 600,
              }}
            >
              {skill}
            </div>
          ))}
        </div>

        {/* Bottom tagline */}
        <div style={{ position: "absolute", bottom: 40, color: "#475569", fontSize: 18 }}>
          get9.uz
        </div>
      </div>
    ),
    { ...size },
  );
}
