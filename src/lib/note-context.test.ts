import { describe, expect, it } from "vitest";
import {
  formFieldLeadIn,
  isShortFormFieldRest,
  normalizeFlattenedNoteContext,
  parseFormContext,
} from "./note-context";

describe("isShortFormFieldRest", () => {
  it("treats bare / short form gaps as fields", () => {
    expect(isShortFormFieldRest("1_____")).toBe(true);
    expect(isShortFormFieldRest("1_____ 13th")).toBe(true);
    expect(isShortFormFieldRest("1_____ evenings")).toBe(true);
    expect(isShortFormFieldRest("£11_____")).toBe(true);
  });

  it("treats note phrases as not form fields", () => {
    expect(
      isShortFormFieldRest(
        "making sure the beach does not have 1_____ on it",
      ),
    ).toBe(false);
    expect(isShortFormFieldRest("Help with 1_____ books")).toBe(false);
  });
});

describe("normalizeFlattenedNoteContext", () => {
  it("promotes repeated section labels into headers + bullets", () => {
    const input = [
      "Opportunities for voluntary work in Southoe village",
      "",
      "Library: Help with 1_____ books (times to be arranged)",
      "Library: Help needed to keep 2_____ of books up to date",
      "Lunch club: Help by providing 4_____",
    ].join("\n");

    expect(normalizeFlattenedNoteContext(input)).toBe(
      [
        "Opportunities for voluntary work in Southoe village",
        "",
        "Library",
        "• Help with 1_____ books (times to be arranged)",
        "• Help needed to keep 2_____ of books up to date",
        "Lunch club",
        "• Help by providing 4_____",
      ].join("\n"),
    );
  });

  it("splits an em-dash handout title and promotes unique note labels", () => {
    const input = [
      "Buckworth Conservation Group — Regular activities",
      "",
      "Beach: making sure the beach does not have 1_____ on it",
      "Nature reserve: next task is taking action to attract 3_____ to the place",
    ].join("\n");

    expect(normalizeFlattenedNoteContext(input)).toBe(
      [
        "Buckworth Conservation Group",
        "",
        "Regular activities",
        "",
        "Beach",
        "• making sure the beach does not have 1_____ on it",
        "Nature reserve",
        "• next task is taking action to attract 3_____ to the place",
      ].join("\n"),
    );
  });

  it("leaves short form fields and existing bullets alone", () => {
    const input = [
      "Reservation Form",
      "",
      "Arrival date: 1_____ 13th",
      "Number of guests: 2_____",
      "• already a bullet with 3_____",
    ].join("\n");

    expect(normalizeFlattenedNoteContext(input)).toBe(input);
  });

  it("preserves indented dash sub-bullets instead of collapsing them to •", () => {
    const input = [
      "Bird Migration Theory",
      "",
      "Transmutation theory",
      "• Aristotle believed birds changed from one species into another in summer and winter.",
      "  — In autumn he observed that redstarts experience the loss of 32_____",
      "  – Aristotle's assumptions were logical because the two species had a similar 33_____",
    ].join("\n");

    expect(normalizeFlattenedNoteContext(input)).toBe(
      [
        "Bird Migration Theory",
        "",
        "Transmutation theory",
        "• Aristotle believed birds changed from one species into another in summer and winter.",
        "  – In autumn he observed that redstarts experience the loss of 32_____",
        "  – Aristotle's assumptions were logical because the two species had a similar 33_____",
      ].join("\n"),
    );
  });

  it("promotes em-dash section labels used in flattened listening notes", () => {
    const input = [
      "Advice on surfing holidays",
      "",
      "County Mayo — Good surf school at 4_____ beach",
      "County Mayo — Surf camp lasts for one 5_____",
      "Weather — Best month to go: 7_____",
    ].join("\n");

    expect(normalizeFlattenedNoteContext(input)).toBe(
      [
        "Advice on surfing holidays",
        "",
        "County Mayo",
        "• Good surf school at 4_____ beach",
        "• Surf camp lasts for one 5_____",
        "Weather",
        "• Best month to go: 7_____",
      ].join("\n"),
    );
  });
});

describe("parseFormContext", () => {
  it("keeps bold empty labels as left-column form sections", () => {
    const rows = parseFormContext(
      [
        "**Additional baggage allowance**",
        "**Maximum weight for carry-on:** 7 kilograms",
        "",
        "**Flight information:**",
        "Passenger's name: Eric 1_____",
        "Booking number: 2_____",
        "Place of departure: Hanoi",
        "",
        "**Pre-order:**",
        "Payment method: 6_____",
      ].join("\n"),
    );

    expect(rows).toContainEqual({
      kind: "intro",
      label: "Maximum weight for carry-on:",
      value: "7 kilograms",
      bold: true,
    });
    expect(rows?.filter((row) => row.kind === "section")).toEqual([
      { kind: "section", text: "Flight information" },
      { kind: "section", text: "Pre-order" },
    ]);
    expect(rows).toContainEqual({
      kind: "field",
      label: "Passenger's name:",
      value: "Eric 1_____",
      nested: true,
    });
  });

  it("keeps wrapped values in the value column (C19 test 2 guitar group)", () => {
    const rows = parseFormContext(
      [
        "Guitar Group",
        "",
        "Coordinator: Gary 1_____",
        "Level: 2_____",
        "Place: the 3_____",
        "4_____ Street",
        "First floor, Room T347",
        "Time: Thursday morning at 5_____",
        "Recommended website: 'The perfect 6_____'",
        "",
      ].join("\n"),
    );

    expect(rows).toEqual([
      { kind: "title", text: "Guitar Group" },
      { kind: "gap" },
      { kind: "field", label: "Coordinator:", value: "Gary 1_____" },
      { kind: "field", label: "Level:", value: "2_____" },
      { kind: "field", label: "Place:", value: "the 3_____" },
      { kind: "continuation", text: "4_____ Street", column: "value" },
      {
        kind: "continuation",
        text: "First floor, Room T347",
        column: "value",
      },
      { kind: "field", label: "Time:", value: "Thursday morning at 5_____" },
      {
        kind: "field",
        label: "Recommended website:",
        value: "'The perfect 6_____'",
      },
    ]);
  });

  it("marks a line that opens a new block of fields as a section header", () => {
    const rows = parseFormContext(
      [
        "CRIME REPORT FORM",
        "",
        "Personal information",
        "Name: Louise Taylor",
        "Nationality: 1_____",
        "Occupation: interior designer",
        "",
        "Details of theft",
        "Items stolen: a wallet containing approximately £4_____",
        "Date of theft: 6_____",
      ].join("\n"),
    );

    expect(rows?.filter((r) => r.kind === "header")).toEqual([
      { kind: "header", text: "Personal information" },
      { kind: "header", text: "Details of theft" },
    ]);
    expect(rows?.filter((r) => r.kind === "title")).toEqual([
      { kind: "title", text: "CRIME REPORT FORM" },
    ]);
  });

  it("declines bulleted handouts and tables — the notes renderer owns those", () => {
    expect(
      parseFormContext(
        [
          "CAR INSURANCE",
          "",
          "Insurance details:",
          "• Company: 3_____",
          "• Policy number: 4_____",
          "• Date: 5_____",
        ].join("\n"),
      ),
    ).toBeNull();

    expect(
      parseFormContext("Day | Activity\nMonday: 1_____ | swimming"),
    ).toBeNull();
  });

  it("declines note handouts that only happen to contain a couple of labels", () => {
    expect(
      parseFormContext(
        [
          "Bird migration",
          "",
          "Beach: making sure the beach does not have 1_____ on it",
          "Aristotle believed birds changed from one species into another.",
          "In autumn he observed that redstarts experience the loss of 2_____",
          "Assumptions were logical because the two species had a similar 3_____",
        ].join("\n"),
      ),
    ).toBeNull();
  });
});

describe("parseFormContext — mixed handouts", () => {
  it("keeps bullets that hang off a field, with their own markers", () => {
    const rows = parseFormContext(
      [
        "STUDENT DETAILS",
        "",
        "Name: Anita Newman",
        "Room number: 6_____",
        "Job reference: 7_____",
        "",
        "Interview details:",
        "• Time: 8_____",
        "• Date: 9_____",
      ].join("\n"),
    );

    expect(rows?.filter((r) => r.kind === "bullet")).toEqual([
      { kind: "bullet", marker: "•", text: "Time: 8_____" },
      { kind: "bullet", marker: "•", text: "Date: 9_____" },
    ]);
  });

  it("keeps (a)/(b) markers on sub-items", () => {
    const rows = parseFormContext(
      [
        "APPLICATION FORM",
        "",
        "Full name: 1_____",
        "Address: 2_____",
        "Contact number: 3_____",
        "Qualifications:",
        "(a) A levels",
        "(b) 4_____",
      ].join("\n"),
    );

    expect(rows?.filter((r) => r.kind === "bullet")).toEqual([
      { kind: "bullet", marker: "(a)", text: "A levels" },
      { kind: "bullet", marker: "(b)", text: "4_____" },
    ]);
  });

  it("treats a question label as a field ('Special offer? Yes, from 5_____')", () => {
    const rows = parseFormContext(
      [
        "COMPLAINT RECORD",
        "",
        "Holiday booked in name of: 1_____",
        "Booking reference: 4_____",
        "Special offer? Yes, from 5_____",
        "Insurance? Yes, had 6_____",
      ].join("\n"),
    );

    expect(rows).toContainEqual({
      kind: "field",
      label: "Special offer?",
      value: "Yes, from 5_____",
    });
    expect(rows).toContainEqual({
      kind: "field",
      label: "Insurance?",
      value: "Yes, had 6_____",
    });
  });

  it("puts free lines under a section head at full width, values in column two", () => {
    const rows = parseFormContext(
      [
        "BOOKING FORM",
        "",
        "Name: Carla 1_____",
        "Date: 3_____",
        "Number of people: 16-17 (capacity is no more than 4_____",
        "people)",
        "",
        "MENU",
        "Seven 5_____",
        "Two ham and cheese and two 6_____",
      ].join("\n"),
    );

    expect(rows).toContainEqual({
      kind: "continuation",
      text: "people)",
      column: "value",
    });
    expect(rows).toContainEqual({
      kind: "continuation",
      text: "Seven 5_____",
      column: "full",
    });
  });

  it("still declines a handout the bullets have taken over", () => {
    expect(
      parseFormContext(
        [
          "Customer Satisfaction Survey",
          "",
          "Customer details",
          "• Occupation: 1_____",
          "• Reason for travel today: 2_____",
          "• Name of station returning to: 3_____",
          "• Cost of ticket: £5_____",
        ].join("\n"),
      ),
    ).toBeNull();
  });
});

describe("formFieldLeadIn", () => {
  it("returns nothing when the gap starts the value", () => {
    expect(formFieldLeadIn(" 1_____")).toBe("");
    expect(formFieldLeadIn(" 2_____ years")).toBe("");
    expect(formFieldLeadIn(" _____")).toBe("");
  });

  it("returns the words sitting between the label and the gap", () => {
    expect(formFieldLeadIn(" a 5_____")).toBe("a");
    expect(formFieldLeadIn(" in the 8_____")).toBe("in the");
    expect(formFieldLeadIn(" near the 3_____ entrance")).toBe("near the");
  });

  it("handles currency and dotted gaps", () => {
    expect(formFieldLeadIn(" about £4_____")).toBe("about");
    expect(formFieldLeadIn(" the 7......")).toBe("the");
  });

  it("returns nothing when there is no gap at all", () => {
    expect(formFieldLeadIn(" just some text")).toBe("");
  });
});
