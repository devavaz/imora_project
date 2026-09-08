import { describe, expect, it } from "vitest";

import { FIELDS } from "@/data/kasb/fields";
import { fieldJobs } from "@/data/kasb/it";
import { isKasbFieldFree } from "@/lib/pro/kasb";
import {
  GATED_JOB_KEYS,
  isStripped,
  jobBody,
  readJobBody,
  stripJobBody,
} from "@/lib/kasb/body";

// Top-level await: `fieldJobs` loads the field's dossier on demand.
const sample = (await fieldJobs("moliya"))[0];

describe("stripJobBody", () => {
  it("removes every gated key and keeps everything else", () => {
    const teaser = stripJobBody(sample) as Record<string, unknown>;
    for (const key of GATED_JOB_KEYS) {
      expect(teaser[key], `${key} must not survive stripping`).toBeUndefined();
    }
    // The teaser is what the page and the plate are built from.
    expect(teaser.id).toBe(sample.id);
    expect(teaser.name).toEqual(sample.name);
    expect(teaser.pay).toEqual(sample.pay);
    expect(teaser.day).toEqual(sample.day);
    expect(teaser.time).toEqual(sample.time);
    expect(teaser.degree).toBe(sample.degree);
    expect(teaser.x).toBe(sample.x);
    expect(teaser.y).toBe(sample.y);
  });

  it("round-trips: teaser + body is the job again", () => {
    expect({ ...stripJobBody(sample), ...jobBody(sample) }).toEqual(sample);
  });

  it("reports a stripped job as stripped and an intact one as not", () => {
    expect(isStripped(stripJobBody(sample))).toBe(true);
    expect(isStripped(sample)).toBe(false);
    expect(readJobBody(sample)).toEqual(jobBody(sample));
    expect(readJobBody(stripJobBody(sample))).toBeNull();
  });
});

describe("what a locked field's page would ship", () => {
  /**
   * The leak this whole split exists to close: the map page hands every job
   * in the field to the panel, so before stripping, one locked field's HTML
   * carried the researched answers for all of its jobs.
   */
  it("leaves no researched prose on any job of a locked field", async () => {
    const locked = FIELDS.find((f) => !isKasbFieldFree(f.slug));
    expect(locked, "every field is free — the gate does nothing").toBeDefined();

    const shipped = (await fieldJobs(locked!.slug)).map(stripJobBody);
    expect(shipped.length).toBeGreaterThan(0);
    for (const job of shipped) {
      expect(readJobBody(job)).toBeNull();
      // `day` is the teaser and must survive — a page that answers nothing
      // ranks for nothing.
      expect(job.day).toBeDefined();
    }
  });

  it("ships the free field whole", async () => {
    const free = FIELDS.find((f) => isKasbFieldFree(f.slug))!;
    for (const job of await fieldJobs(free.slug)) {
      expect(readJobBody(job)).not.toBeNull();
    }
  });
});
