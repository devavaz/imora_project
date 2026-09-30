// Parallel Task API (https://parallel.ai) as a research backend for the
// universities pipeline — `UNI_CLI=parallel`.
//
// agy and codex are chat CLIs that happen to search, and they bill research
// as conversation tokens against an account cap; a batch of universities
// exhausts it. Parallel is a paid research API instead: one task run per
// record, billed per run, with no conversation to run out of.
//
// It answers in a JSON schema rather than free text, so there is no prose to
// salvage. The schema below is the record `uni-schema.mjs` validates, with
// every field required and the optional ones nullable (Parallel's rule), plus
// one `unavailable` field standing in for the prompt's "answer
// {unavailable: …} instead" branch, which a single object schema cannot
// express as a union. `toRecordText` folds it back to that shape, so the
// caller's validate/retry loop sees exactly what an agy answer would give it.
//
// Env:
//   PARALLEL_API_KEY           required (.env.local)
//   UNI_PARALLEL_PROCESSOR     processor tier, default "core"; "pro" for the
//                              records core gets wrong. See
//                              https://docs.parallel.ai/task-api/guides/choose-a-processor
//
// The rest of the pipeline is synchronous (`execFileSync` on a CLI), so this
// file is also that CLI: `node scripts/lib/parallel.mjs < prompt.txt` prints
// the record JSON. `runParallel` in opencode.mjs spawns it.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { SOURCE_FIELDS } from "../admission/uni-schema.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const API = "https://api.parallel.ai/v1/tasks/runs";

export const PARALLEL_PROCESSOR = process.env.UNI_PARALLEL_PROCESSOR || "core";

const nullable = (type) => ({ type: [type, "null"] });
const obj = (properties) => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});

const RECORD_SCHEMA = obj({
  unavailable: {
    ...nullable("string"),
    description:
      'null when the record is complete. Otherwise "<field>: <what you looked at>" for tuition or ' +
      "deadline genuinely not published — then every other field may be null. A missing IELTS " +
      "number is not a reason: use band null + englishNote.",
  },
  id: nullable("string"),
  name: nullable("string"),
  city: { ...nullable("string"), description: "At most 80 characters" },
  country: { ...nullable("string"), description: "Two-letter ISO code, lowercase" },
  type: { type: ["string", "null"], enum: ["public", "private", null] },
  level: nullable("string"),
  band: { ...nullable("number"), description: "IELTS minimum, or null if the university publishes no IELTS number" },
  englishNote: {
    ...nullable("string"),
    description: 'Only when band is null: what the university asks instead, ≤80 chars, e.g. "CEFR B2 required"',
  },
  altProof: { type: "array", items: { type: "string" } },
  /* Length limits are the validator's (uni-schema.mjs). Parallel does not
     accept `maxLength`, so they ride in the descriptions — without them the
     fee arrived as a sentence and every such record paid for a retry. */
  tuition: {
    anyOf: [
      obj({
        usd: { type: "number" },
        local: { type: "string", description: 'At most 40 characters, e.g. "€3,900" or "₩8,200,000"' },
      }),
      { type: "null" },
    ],
  },
  scholarship: {
    anyOf: [
      obj({
        name: { type: "string", description: "At most 120 characters" },
        usd: { type: "number" },
        local: { type: "string", description: 'At most 60 characters, e.g. "€2,000 / year"' },
        coveragePercent: { type: "number", description: "Whole number 1–100" },
      }),
      { type: "null" },
    ],
  },
  livingUsd: nullable("number"),
  deadline: { ...nullable("string"), description: "YYYY-MM-DD" },
  rounds: {
    type: "array",
    items: obj({
      name: { type: "string", description: "Short round label, at most 80 characters, e.g. \"Round 1\"" },
      deadline: { type: "string", description: "YYYY-MM-DD" },
    }),
  },
  intake: { ...nullable("string"), description: "At most 60 characters" },
  language: { ...nullable("string"), description: "At most 80 characters" },
  acceptance: nullable("number"),
  programs: {
    type: "array",
    description: "Three to five English-taught programmes at this level — never fewer than two",
    items: obj({ name: { type: "string" }, isced: nullable("string") }),
  },
  website: nullable("string"),
  sources: {
    type: "array",
    items: obj({
      /* The validator's own list, as an enum — a free string let the model
         cite a page for "level" and pay for a retry. */
      fields: { type: "array", items: { type: "string", enum: SOURCE_FIELDS } },
      title: { type: "string" },
      url: { type: "string" },
      checked: { type: "string" },
    }),
  },
  updated: nullable("string"),
});

/**
 * In a Claude Code cloud session the key is an environment "API credential":
 * the agent proxy adds it to requests for api.parallel.ai and the session
 * never sees it. `PARALLEL_VIA_PROXY=1` sends requests without the header so
 * the proxy can supply it.
 */
function apiKey() {
  if (process.env.PARALLEL_VIA_PROXY === "1") return null;
  if (!process.env.PARALLEL_API_KEY) {
    try {
      process.loadEnvFile(path.join(ROOT, ".env.local"));
    } catch {
      /* no file — reported below */
    }
  }
  const key = process.env.PARALLEL_API_KEY;
  if (!key) throw new Error("PARALLEL_API_KEY is not set (add it to .env.local)");
  return key;
}

/* `uni-discover` asks a different question — a list of names and domains —
   so it gets its own schema. Picked by name on the CLI (`parallel.mjs
   discover`); the record schema is the default. */
const DISCOVER_SCHEMA = obj({
  universities: {
    type: "array",
    items: obj({
      id: { type: "string", description: "short lowercase slug, e.g. kaist" },
      name: { type: "string" },
      city: { type: "string" },
      country: { ...nullable("string"), description: "two-letter ISO country code, lowercase; null when the question already fixes the country" },
      domain: { type: "string", description: "the university's own domain, e.g. kaist.ac.kr" },
      ieltsBand: { type: "number", description: "the minimum IELTS Academic overall score the page states" },
      ieltsUrl: {
        type: "string",
        description: "a page on the university's own domain that states that IELTS minimum in words",
      },
    }),
  },
});

/**
 * One claim from an admission lesson, checked against the official page that
 * sets it (`admission:plain-check`). "outdated" is its own verdict because it
 * is the common one: the lessons were researched a year ago, and a figure that
 * was right for 2025/26 is what a fact-check most often catches.
 */
const CLAIM_SCHEMA = obj({
  verdict: { type: "string", enum: ["confirmed", "outdated", "wrong", "unverifiable"] },
  current: { ...nullable("string"), description: "The correct current figure or rule, when not confirmed" },
  year: { ...nullable("string"), description: "The intake or year the official figure applies to" },
  url: { ...nullable("string"), description: "The official page (government, embassy, university) that states it" },
  note: { type: "string", description: "One sentence: what the official page says" },
});

/**
 * One writing topic of the motivation-letter course (`admission:essay-research`):
 * the best pages that teach it, what each one actually says (paraphrased, never
 * quoted at length), and the mistakes readers name. `url` is the page a student
 * opens themselves, and it is checked afterwards — a model will happily invent
 * a plausible one.
 */
const ESSAY_SCHEMA = obj({
  topic: { type: "string" },
  sources: {
    type: "array",
    description: "The best 6 to 10 pages that teach this topic, strongest first",
    items: obj({
      title: { type: "string" },
      publisher: { type: "string", description: "Who published it, e.g. University of Oxford Admissions" },
      url: { type: "string", description: "The exact page. Never a search page or a homepage" },
      kind: {
        type: "string",
        enum: ["admissions-office", "scholarship-body", "writing-centre", "admissions-officer-interview", "guide", "research"],
      },
      why: { type: "string", description: "One sentence: why this source is worth a student's time" },
      advice: {
        type: "array",
        description: "Two to four concrete pieces of advice it gives, each paraphrased in your own words, at most 220 characters",
        items: { type: "string" },
      },
      example: {
        ...nullable("string"),
        description: "If the page shows a sample or annotated passage, what it demonstrates in one sentence. Null otherwise",
      },
    }),
  },
  mistakes: {
    type: "array",
    description: "Mistakes that readers or officers say they see most, each with the page that says it",
    items: obj({
      mistake: { type: "string", description: "At most 160 characters" },
      fix: { type: "string", description: "At most 160 characters" },
      url: { type: "string" },
    }),
  },
  facts: {
    type: "array",
    description: "Hard, checkable facts a student needs: word limits, formats, deadlines' rules, policy changes. Dated",
    items: obj({
      fact: { type: "string", description: "At most 220 characters" },
      year: { ...nullable("string"), description: "Which intake or year it applies to" },
      url: { type: "string" },
    }),
  },
});

export const SCHEMAS = { record: RECORD_SCHEMA, discover: DISCOVER_SCHEMA, claim: CLAIM_SCHEMA, essay: ESSAY_SCHEMA };

/** The schema answer → the text an agy run would have printed. */
export function toRecordText(content) {
  const value = typeof content === "string" ? JSON.parse(content) : content;
  if (value && typeof value.unavailable === "string" && value.unavailable.trim()) {
    return JSON.stringify({ unavailable: value.unavailable });
  }
  const { unavailable: _, ...record } = value;
  /* A source that names no field backs nothing, and the validator rejects the
     whole record for it — a paid retry to lose a line that carried no claim. */
  if (Array.isArray(record.sources)) {
    /* Same for a URL past the validator's 1000 characters — Korean notice
       boards carry session queries that long, and such a link rots anyway. If
       it was the only citation for a load-bearing figure, validation still
       fails and says so. */
    record.sources = record.sources.filter(
      (s) => Array.isArray(s.fields) && s.fields.length > 0 && String(s.url).length <= 1000,
    );
  }
  /* A schema array is always present; the record wants rounds absent, not []. */
  if (Array.isArray(record.rounds) && record.rounds.length === 0) delete record.rounds;
  /* The schema makes isced nullable; the record wants it absent. */
  if (Array.isArray(record.programs)) {
    record.programs = record.programs.map((p) => (p.isced ? p : { name: p.name }));
  }
  return JSON.stringify(record);
}

/** One task run, start to finish. Returns the record as JSON text. */
export async function runParallelTask(
  prompt,
  { timeoutMs = 900_000, schema = "record", processor = PARALLEL_PROCESSOR } = {},
) {
  const key = apiKey();
  const headers = { ...(key ? { "x-api-key": key } : {}), "content-type": "application/json" };
  const res = await fetch(API, {
    method: "POST",
    headers,
    body: JSON.stringify({
      input: prompt,
      processor,
      task_spec: { output_schema: { type: "json", json_schema: SCHEMAS[schema] } },
    }),
  });
  if (!res.ok) throw new Error(`parallel create ${res.status}: ${await res.text()}`);
  const { run_id: runId } = await res.json();

  /* The result endpoint blocks up to `timeout` seconds; loop until the whole
     budget is spent, since a run can outlast one wait. Each wait stays under
     Node's 300s headers timeout — past it `fetch` throws "fetch failed", and
     a throw here used to send the caller back to create a second, billed run
     while the first was still working. A dropped poll is retried on the SAME
     run instead. */
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const wait = Math.max(1, Math.min(240, Math.round((deadline - Date.now()) / 1000)));
    let r;
    try {
      r = await fetch(`${API}/${runId}/result?timeout=${wait}`, { headers });
    } catch {
      await new Promise((ok) => setTimeout(ok, 5_000));
      continue;
    }
    if (r.status === 408 || r.status === 504) continue;
    const body = await r.text();
    if (!r.ok) throw new Error(`parallel run ${runId} ${r.status}: ${body.slice(0, 500)}`);
    const out = JSON.parse(body);
    if (out.run?.status === "failed") {
      throw new Error(`parallel run ${runId} failed: ${JSON.stringify(out.run.errors)}`);
    }
    const content = out.output?.content;
    if (schema !== "record") return typeof content === "string" ? content : JSON.stringify(content);
    return toRecordText(content);
  }
  const err = new Error(`parallel run ${runId} timed out`);
  err.code = "ETIMEDOUT";
  throw err;
}

/* CLI: prompt on stdin → record JSON on stdout. */
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const prompt = fs.readFileSync(0, "utf8");
  const schema = process.argv[2] || "record";
  if (!(schema in SCHEMAS)) {
    console.error(`unknown schema "${schema}" — one of: ${Object.keys(SCHEMAS).join(", ")}`);
    process.exit(1);
  }
  runParallelTask(prompt, {
    timeoutMs: Number(process.env.UNI_RESEARCH_TIMEOUT_MS) || 900_000,
    schema,
  })
    .then((text) => process.stdout.write(text))
    .catch((err) => {
      console.error(String(err.message || err));
      process.exit(1);
    });
}
