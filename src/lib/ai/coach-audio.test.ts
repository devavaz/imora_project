import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("@/lib/r2", () => ({ getR2Client: () => ({}), R2_BUCKET: "" }));

const { checkClip, pcmToWav, splitSentences, stitch } = await import("./coach-audio");

describe("splitSentences", () => {
  it("gives one clip per sentence", () => {
    expect(splitSentences("Your Matching Headings accuracy is 42%. Read the first line. You have 23 days left.")).toEqual([
      "Your Matching Headings accuracy is 42%.",
      "Read the first line.",
      "You have 23 days left.",
    ]);
  });

  it("folds a fragment into the sentence before it", () => {
    expect(splitSentences("Read each paragraph first. Then decide. Good luck today, Aziza.")).toEqual([
      "Read each paragraph first. Then decide.",
      "Good luck today, Aziza.",
    ]);
  });

  it("caps the parallel requests at six", () => {
    const eight = Array.from({ length: 8 }, (_, i) => `This is sentence number ${i + 1}.`).join(" ");
    expect(splitSentences(eight)).toHaveLength(6);
  });
});

describe("checkClip", () => {
  const rate = 24000;
  const bytes = (seconds: number) => Math.round(seconds * rate) * 2;
  const sentence = "Today, read each paragraph's first and last sentence before the headings."; // 11 words

  it("accepts speech at a normal rate", () => {
    expect(checkClip(bytes(5), rate, sentence)).toBeNull();
  });

  it("refuses silence, a cut-off clip, and a clip that read the instruction too", () => {
    expect(checkClip(bytes(0.3), rate, sentence)).toMatch(/too short/);
    expect(checkClip(bytes(1.5), rate, sentence)).toMatch(/words\/s/); // ~7 words a second: cut short
    expect(checkClip(bytes(20), rate, sentence)).toMatch(/words\/s/); // 0.6: something extra was said
  });
});

describe("pcmToWav + stitch", () => {
  it("writes a 16-bit mono WAV header the browser can play", () => {
    const pcm = Buffer.alloc(4800);
    const wav = pcmToWav(pcm, 24000);
    expect(wav.length).toBe(44 + 4800);
    expect(wav.toString("ascii", 0, 4)).toBe("RIFF");
    expect(wav.toString("ascii", 8, 12)).toBe("WAVE");
    expect(wav.readUInt16LE(22)).toBe(1); // mono
    expect(wav.readUInt32LE(24)).toBe(24000);
    expect(wav.readUInt16LE(34)).toBe(16);
    expect(wav.readUInt32LE(40)).toBe(4800);
  });

  it("puts the same pauses between sentences as the drill pipeline", () => {
    const rate = 24000;
    const clip = Buffer.alloc(rate * 2); // one second
    const out = stitch([clip, clip, clip], rate);
    // 250ms lead + 3 × 1s + 2 × 350ms gaps + 400ms tail = 4.35s
    expect(out.length / 2 / rate).toBeCloseTo(4.35, 3);
  });
});
