import { describe, expect, it } from "vitest";

import { cleanTranscript, nameSpeakers } from "./podcast-episodes.mjs";

describe("cleanTranscript", () => {
  it("drops page furniture after the last spoken line", () => {
    expect(cleanTranscript("Neil: Goodbye!\nNext\n[Next link]\n[Find more programmes like this on ___ ]")).toBe("Neil: Goodbye!");
    expect(cleanTranscript("Sam: Goodbye!\n&emsp;")).toBe("Sam: Goodbye!");
    expect(cleanTranscript("Beth: Bye!\nClick here to listen to the full episode of 'X' from BBC's The Global Story")).toBe("Beth: Bye!");
  });
  it("cuts the episode list the page prints after the transcript", () => {
    expect(cleanTranscript("Neil: Bye!\nLatest 6 Minute English\nUnited against food waste\nEpisode 221229")).toBe("Neil: Bye!");
    expect(cleanTranscript("Feifei: Bye bye!\nNext... Office English: Mistakes\nReal Easy English")).toBe("Feifei: Bye bye!");
    expect(cleanTranscript("Rob: Bye.\nNext\nDiscover our other podcasts .")).toBe("Rob: Bye.");
    expect(cleanTranscript("Becca: Bye!\nNow try this...\nDownload a free worksheet .\nLatest Real Easy English")).toBe("Becca: Bye!");
  });
  it("never touches dialogue", () => {
    const t = "Neil: Next, the quiz.\nRob: [laughs] Go on.\nNeil: Bye!";
    expect(cleanTranscript(t)).toBe(t);
  });
});

describe("nameSpeakers", () => {
  it("names placeholders from the presenters' own introductions", () => {
    const t = [
      "Speaker 1: This is a download from BBC Learning English.",
      "Speaker 2: Hello and welcome to the English we speak, with me, Fay Fay.",
      "Speaker 3: And me, Roy. Fay Fay, why are you making that face?",
      "Speaker 2: Because I'm eating something disgusting.",
    ].join("\n");
    expect(nameSpeakers(t)).toBe([
      "Speaker 1: This is a download from BBC Learning English.",
      "Feifei: Hello and welcome to the English we speak, with me, Fay Fay.",
      "Roy: And me, Roy. Fay Fay, why are you making that face?",
      "Feifei: Because I'm eating something disgusting.",
    ].join("\n"));
  });
  it("leaves a name two placeholders both claim", () => {
    const t = "Speaker 1: I'm Phil.\nSpeaker 2: And I'm Phil too.";
    expect(nameSpeakers(t)).toBe(t);
  });
  it("ignores I'm followed by a word that is not a name", () => {
    expect(nameSpeakers("Speaker 1: I'm Not sure.")).toBe("Speaker 1: I'm Not sure.");
    const title = "Speaker 1: This episode is called I'm Scared I Can't Be Myself.";
    expect(nameSpeakers(title)).toBe(title);
  });
  it("spells a presenter one way", () => {
    expect(nameSpeakers("Speaker 1: And I'm Pipper.\nSpeaker 2: I'm Fay Fay.")).toBe("Pippa: And I'm Pipper.\nFeifei: I'm Fay Fay.");
  });
  it("corrects a presenter Gemini named wrongly from their own introduction", () => {
    const t = "Rob: This is News Review. I'm Neil.\nBeth: And I'm Beth.\nRob: Let's look at the headline.";
    expect(nameSpeakers(t)).toBe("Neil: This is News Review. I'm Neil.\nBeth: And I'm Beth.\nNeil: Let's look at the headline.");
  });
  it("leaves a swap alone: it cannot be told from lines shifted by one", () => {
    const t = "Phil: I'm Neil.\nNeil: And I'm Phil.";
    expect(nameSpeakers(t)).toBe(t);
  });
  it("leaves one label that introduces two people", () => {
    const t = "Neil: Welcome, with me, Feifei.\nNeil: And hello, I'm Neil.";
    expect(nameSpeakers(t)).toBe(t);
  });
  it("never touches a transcript that already has names", () => {
    const t = "Neil: I'm Neil.\nBeth: And I'm Beth.";
    expect(nameSpeakers(t)).toBe(t);
  });
});
