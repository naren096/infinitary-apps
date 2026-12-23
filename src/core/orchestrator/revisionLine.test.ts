import { describe, expect, it } from "vitest";
import { revisionLineWords } from "./revisionLine";

/**
 * The line a revision writes in a card's thread (INF-11335, the captain's
 * "why this card keeps getting advised? bug?": every revision of a review
 * card read "revised: <title>", whatever it changed).
 */

const question = `<fieldset><legend>What should happen with the finding?</legend><label><input type="radio" name="finding" value="fix" data-inf-recommended> Fix it before merging</label><label><input type="radio" name="finding" value="later"> File it for later</label><label><input type="radio" name="finding" value="other" data-inf-write-in> Something else</label></fieldset>`;
const review = (findings: string, checked: string, asked = question) =>
  `<p>One finding is left before this change can merge.</p><h2>Findings</h2><p>${findings}</p><h2>Checked</h2><p>${checked}</p>${asked}`;
const actions = [
  { id: "send", label: "Send choice", default: true },
  { id: "not-now", label: "Not now" },
];
const card = (body: string, more: Partial<{ title: string; actions: typeof actions }> = {}) => ({
  title: "Review of the export fix: one finding left",
  body,
  actions,
  ...more,
});

describe("revisionLineWords", () => {
  it("names the section a recheck changed and says the question and its choices are unchanged", () => {
    expect(
      revisionLineWords(
        card(review("The export skips empty rows.", "Reviewed at 3d60118.")),
        card(review("The export skips empty rows.", "Reviewed again at 96c7082.")),
      ),
    ).toBe("Changed “Checked”; the question and its choices are unchanged");
  });

  it("names new choices and drops the unchanged clause", () => {
    expect(
      revisionLineWords(
        card(review("The export skips empty rows.", "Reviewed at 3d60118.")),
        card(
          review("The export skips empty rows. The header row is fixed.", "Reviewed at 3d60118."),
          {
            actions: [...actions, { id: "merge-anyway", label: "Merge with the finding" }],
          },
        ),
      ),
    ).toBe("Changed “Findings” and the choices");
  });

  it("names a changed question", () => {
    const narrower = question.replace("Something else", "Ask me again");
    expect(
      revisionLineWords(
        card(review("The export skips empty rows.", "Reviewed at 3d60118.")),
        card(review("The export skips empty rows.", "Reviewed at 3d60118.", narrower)),
      ),
    ).toBe("Changed the question and “Checked”");
  });

  it("names a decision's new title and keeps the clause off", () => {
    const body = review("The export skips empty rows.", "Reviewed at 3d60118.");
    expect(
      revisionLineWords(card(body), card(body, { title: "Review of the export fix: ready" })),
    ).toBe("Changed the title");
  });

  it("never says a note's question is unchanged: a note asks none", () => {
    expect(
      revisionLineWords(
        card(review("The export skips empty rows.", "Reviewed at 3d60118.", ""), { actions: [] }),
        card(review("The export skips empty rows.", "Reviewed again at 96c7082.", ""), {
          actions: [],
        }),
      ),
    ).toBe("Changed “Checked”");
  });

  it("never says a merge card's question is unchanged: its button merges the version shown", () => {
    const merge = [
      {
        id: "merge",
        label: "Merge",
        default: true,
        effect: { kind: "merge" as const, after: "close" as const },
      },
    ];
    expect(
      revisionLineWords(
        { ...card("<h2>Checked</h2><p>Tests pass.</p>"), actions: merge },
        { ...card("<h2>Checked</h2><p>Tests and journeys pass.</p>"), actions: merge },
      ),
    ).toBe("Changed “Checked”");
  });

  it("names three sections and counts the rest", () => {
    const sections = (words: string[]) =>
      ["Why", "What changed", "Findings", "Checked", "Risk"]
        .map((heading, at) => `<h2>${heading}</h2><p>${words[at]}</p>`)
        .join("");
    expect(
      revisionLineWords(
        card(`${sections(["One.", "Two.", "Three.", "Four.", "Five."])}${question}`),
        card(`${sections(["One!", "Two!", "Three!", "Four!", "Five!"])}${question}`),
      ),
    ).toBe(
      "Changed “Why”, “What changed”, “Findings” and 2 more sections; the question and its choices are unchanged",
    );
  });

  // INF-16969, the captain's pick on INF-16680's review: a card with its own
  // style sheet, or a figure drawn on its own canvas, is compared as prose.
  it("names the section a styled card's recheck changed and compares its question", () => {
    const styled = (checked: string, asked = question) =>
      "<style>.inf-review h2{letter-spacing:.02em}</style>" +
      `<div class="inf-review">${review("The export skips empty rows.", checked, asked)}</div>` +
      '<figure aria-label="Rows exported"><canvas width="510" height="40"></canvas><script>draw()</script></figure>';
    expect(
      revisionLineWords(
        card(styled("Reviewed at 3d60118.")),
        card(styled("Reviewed again at 96c7082.")),
      ),
    ).toBe("Changed “Checked”; the question and its choices are unchanged");
    const narrower = question.replace("Something else", "Ask me again");
    expect(
      revisionLineWords(
        card(styled("Reviewed at 3d60118.")),
        card(styled("Reviewed at 3d60118.", narrower)),
      ),
    ).toBe("Changed the question and “Checked”");
  });

  it("calls a change under no heading the text", () => {
    expect(
      revisionLineWords(
        card(`<p>The export skips empty rows.</p><p>Reviewed at 3d60118.</p>${question}`),
        card(`<p>The export skips empty rows.</p><p>Reviewed again at 96c7082.</p>${question}`),
      ),
    ).toBe("Changed the text; the question and its choices are unchanged");
  });

  it("says the card when what it changed has no place: a removal", () => {
    expect(
      revisionLineWords(
        card(`<p>The export skips empty rows.</p><p>Reviewed at 3d60118.</p>${question}`),
        card(`<p>The export skips empty rows.</p>${question}`),
      ),
    ).toBe("Changed the card; the question and its choices are unchanged");
  });

  it("never says a plan's question is unchanged: with no field to answer, its body is what it asks", () => {
    const plan = (body: string) => ({
      title: "Plan: put the rain outlook above the hourly table",
      body,
      actions: [
        { id: "agree", label: "Agree the plan", default: true },
        { id: "defer", label: "Leave it waiting" },
      ],
    });
    expect(
      revisionLineWords(
        plan(
          "<p>Put the rain outlook above the hourly table. Keep the table in its current order.</p>",
        ),
        plan(
          "<p>Place the rain outlook above the table at both text sizes. Keep the hourly rows in order.</p>",
        ),
      ),
    ).toBe("Changed the text");
  });
});
