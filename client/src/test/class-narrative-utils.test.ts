import { describe, expect, it } from "vitest";
import { narrativeTrail, reviewPanelStart, reviewPanelTabs, revisionLabel, revisionRequestsOf, tokenGapGroups, waitingFor } from "#lib/utils/class-narrative.ts";
import { classUnknownTokens } from "#lib/utils/class-report-texts.ts";
import { NarrativePart, NarrativeRevisionStatus } from "#lib/constants/class-narrative.ts";
import type { NarrativeReview } from "#lib/validation/class-narrative.ts";

const reviewer = (n: number, approved = false) => ({ id: `1a000000-0000-4000-8000-00000000000${n}`, name: `R${n}`, approved });

describe("who a narrative waits for", () => {
  it("names the phase and how many of its reviewers approved, only when more than one person or phase is involved", () => {
    expect(waitingFor({ phases: [{ position: 0, name: null, reviewers: [reviewer(1)] }], phase: 0 })).toBeNull();
    expect(waitingFor({ phases: [{ position: 0, name: null, reviewers: [reviewer(1)] }, { position: 1, name: null, reviewers: [reviewer(2)] }], phase: null })).toBeNull();
    expect(waitingFor({ phases: [{ position: 0, name: null, reviewers: [reviewer(1)] }, { position: 1, name: null, reviewers: [reviewer(2)] }], phase: 1 })).toBe("Waiting for Phase 2");
    expect(waitingFor({ phases: [{ position: 0, name: null, reviewers: [reviewer(1, true), reviewer(2)] }], phase: 0 })).toBe("Waiting for Phase 1 (1 of 2 approved)");
    // A named phase goes by its name, in the wait and in the trail.
    expect(waitingFor({ phases: [{ position: 0, name: null, reviewers: [reviewer(1)] }, { position: 1, name: "Principal Sign-off", reviewers: [reviewer(2)] }], phase: 1 })).toBe("Waiting for Principal Sign-off");
  });

  it("numbers each revision request in the trail, and names the phase only when the review has more than one", () => {
    const entry = (decision: string, phase: number | null) => ({ decision, comment: "", phase, actor_name: "E", created_at: "2026-11-05T03:00:00.000Z" }) as NarrativeReview;
    const trail = [entry("REVISION_REQUESTED", 0), entry("SUBMITTED", null), entry("REVISION_REQUESTED", 0), entry("SUBMITTED", null)];
    expect(narrativeTrail(trail).map((row) => row.what)).toEqual(["Revision 2 Requested", "Sent to Editor", "Revision 1 Requested", "Sent to Editor"]);
    expect(narrativeTrail([entry("APPROVED", 0), entry("SUBMITTED", null)], 2).map((row) => row.what)).toEqual(["Approved (Phase 1)", "Sent to Editor"]);
    expect(narrativeTrail([entry("APPROVED", 0)]).map((row) => row.what)).toEqual(["Approved"]);
    expect(narrativeTrail([entry("APPROVED", 1), entry("APPROVED", 0)], [{ position: 0, name: null }, { position: 1, name: "Principal Sign-off" }]).map((row) => row.what)).toEqual(["Approved (Principal Sign-off)", "Approved (Phase 1)"]);
    expect(narrativeTrail([entry("RETURNED_TO_DRAFT", null), entry("APPROVED", 0)]).map((row) => row.what)).toEqual(["Returned to Draft", "Approved"]);
  });
});

describe("the points of the revision requests", () => {
  const MATH = "5a000000-0000-4000-8000-000000000001";
  const subjects = [{ subject_id: MATH, subject_name: "Mathematics" }];
  const request = (id: string, created_at: string, extra: Partial<NarrativeReview>) => ({ id, decision: "REVISION_REQUESTED", comment: "", phase: 0, actor_name: "Editor", created_at, ...extra }) as NarrativeReview;

  it("keeps each point with its own words, grouped by round from the newest", () => {
    const rounds = revisionRequestsOf([
      request("r2", "2026-12-14T03:00:00.000Z", { comment: "WDYM\nWDMY again", items: [{ id: "r2:0", target: { scope: "SUMMARY" }, comment: "WDYM", status: NarrativeRevisionStatus.OPEN }, { id: "r2:1", target: { scope: "SUMMARY_PART", level: 2, part: NarrativePart.HIGHLIGHTS, selected_text: "A long sentence." }, comment: "WDMY again", status: NarrativeRevisionStatus.OPEN }] }),
      { id: "s", decision: "SUBMITTED", comment: "", phase: null, actor_name: "Rina", created_at: "2026-12-13T03:00:00.000Z" } as NarrativeReview,
      request("r1", "2026-12-12T03:00:00.000Z", { comment: "Older words.", targets: [{ scope: "SUBJECT", subject_id: MATH }] }),
    ], subjects);

    expect(rounds.map((round) => round.round)).toEqual([2, 1]);
    expect(rounds[0]!.points.map((point) => [point.label, point.comment, point.quote])).toEqual([["Learning Focus", "WDYM", ""], ["Level 2 · Highlights", "WDMY again", "A long sentence."]]);
    expect(rounds[1]!.points.map((point) => [point.label, point.comment])).toEqual([["Mathematics", "Older words."]]);
  });

  it("names a point on another teacher's section with its writers, apart from the reader's own", () => {
    const ENGLISH = "5a000000-0000-4000-8000-000000000002";
    const sections = [{ key: MATH, name: "Mathematics", writers: ["Rina"] }, { key: ENGLISH, name: "English", writers: ["Ayu"] }];
    const rounds = revisionRequestsOf(
      [request("r1", "2026-12-14T03:00:00.000Z", { items: [{ id: "r1:0", target: { scope: "SUBJECT", subject_id: ENGLISH }, comment: "WDYM?", status: NarrativeRevisionStatus.OPEN }, { id: "r1:1", target: { scope: "SUBJECT", subject_id: MATH }, comment: "Shorter", status: NarrativeRevisionStatus.OPEN }] })],
      subjects,
      [],
      { sections, mine: (target) => target.subject_id === MATH },
    );
    expect(rounds[0]!.points.map((point) => [point.label, point.mine, point.writers])).toEqual([["English", false, ["Ayu"]], ["Mathematics", true, []]]);
  });

  it("names a target in words", () => {
    expect([revisionLabel({ scope: "GENERAL" }, subjects), revisionLabel({ scope: "SUBJECT", subject_id: MATH }, subjects), revisionLabel({ scope: "SUBJECT", subject_id: "x" }, subjects)]).toEqual(["Whole Narrative", "Mathematics", "Subject"]);
  });
});

describe("the tabs of the review panel", () => {
  it("adds Revisions once one was asked, counting the latest request, and opens there while the narrative is sent back", () => {
    const none = reviewPanelTabs([], []);
    expect(none.map((tab) => tab.value)).toEqual(["NEXT", "TRAIL"]);
    const asked = reviewPanelTabs([{ id: "r", decision: "REVISION_REQUESTED", comment: "a", phase: 0, actor_name: "E", created_at: "2026-12-14T03:00:00.000Z", targets: [{ scope: "SUMMARY" }, { scope: "GENERAL" }] } as NarrativeReview], []);
    expect(asked.map((tab) => [tab.value, "count" in tab ? tab.count : null])).toEqual([["NEXT", null], ["REVISIONS", 2], ["TRAIL", null]]);
    expect([reviewPanelStart("REVISION_REQUESTED", asked), reviewPanelStart("EDITOR_REVIEW", asked), reviewPanelStart("REVISION_REQUESTED", none)]).toEqual(["REVISIONS", "NEXT", "NEXT"]);
    // The editor with unclear points to answer starts where they are.
    expect(reviewPanelStart("EDITOR_REVIEW", asked, 2)).toBe("REVISIONS");
    // A writer with no open point on their own sections starts on what happens next.
    expect(reviewPanelStart("REVISION_REQUESTED", asked, 0, false)).toBe("NEXT");
    // A dot on Revisions when something there waits for the viewer.
    const reviews = [{ id: "r", decision: "REVISION_REQUESTED", comment: "x", phase: 0, actor_name: "E", created_at: "2026-12-14T01:00:00.000Z", items: [{ id: "r:0", target: { scope: "SUMMARY" }, comment: "x", status: NarrativeRevisionStatus.OPEN }] }] as NarrativeReview[];
    expect(reviewPanelTabs(reviews, [], true).find((tab) => tab.value === "REVISIONS")).toMatchObject({ dot: true });
    expect(reviewPanelTabs(reviews, []).find((tab) => tab.value === "REVISIONS")).toMatchObject({ dot: false });
  });
});

describe("the trail of a revision request", () => {
  it("lists each point with its own words and the writer's question under it, instead of all the words run together", () => {
    const [step] = narrativeTrail([{ id: "r", decision: "REVISION_REQUESTED", comment: "WDYM?\nWDYM again?", phase: 0, actor_name: "Super Admin", created_at: "2026-12-14T01:00:00.000Z", items: [
      { id: "r:0", target: { scope: "SUMMARY" }, comment: "WDYM?", status: NarrativeRevisionStatus.UNCLEAR, question: { text: "Hah?", by: "Guru TK Rina", at: "2026-12-14T02:00:00.000Z" } },
      { id: "r:1", target: { scope: "SUMMARY_PART", level: 3, part: NarrativePart.HIGHLIGHTS }, comment: "WDYM again?", status: NarrativeRevisionStatus.OPEN },
    ] } as NarrativeReview]);

    expect(step).toMatchObject({ what: "Revision 1 Requested", who: "Super Admin", comment: undefined });
    expect(step!.points).toEqual([
      { label: "Learning Focus", text: "WDYM?", reply: { label: "Question · Guru TK Rina", text: "Hah?" } },
      { label: "Level 3 · Highlights", text: "WDYM again?" },
    ]);
  });
});

describe("the trail of an answered unclear point", () => {
  it("says whether the editor closed it or replied in a later revision", () => {
    const steps = narrativeTrail([
      { id: "r2", decision: "REVISION_REQUESTED", comment: "", phase: 0, actor_name: "Editor", created_at: "2026-12-15T01:00:00.000Z", items: [{ id: "r2:0", target: { scope: "SUMMARY" }, comment: "Still?", status: NarrativeRevisionStatus.CLOSED, closed: { by: "Super Admin", at: "" } }] },
      { id: "r1", decision: "REVISION_REQUESTED", comment: "", phase: 0, actor_name: "Editor", created_at: "2026-12-14T01:00:00.000Z", items: [{ id: "r1:0", target: { scope: "SUMMARY" }, comment: "WDYM?", status: NarrativeRevisionStatus.REPLIED, replied_in: "r2" }] },
    ] as NarrativeReview[]);
    expect(steps[0]!.points[0]).toMatchObject({ answer: "Closed · Super Admin" });
    expect(steps[1]!.points[0]).toMatchObject({ answer: "Replied in Revision 2" });
  });
});


describe("the words between braces of a class text", () => {
  it("knows the words of the Insert Word list of a class, not the SE words of the IEP", () => {
    expect(classUnknownTokens("{student_name} {nick_name} {class} {period} {homeroom_teacher} {supporting_homeroom_teacher} {subject_teachers} {principal} {mother} {father} {guardian} {parents}", [])).toEqual([]);
    expect(classUnknownTokens("{teacher} and {se_head} and {fater}", [])).toEqual(["{teacher}", "{se_head}", "{fater}"]);
  });

  it("puts the words some students have nothing for under each student", () => {
    expect(tokenGapGroups([
      { student_id: "a", student_name: "Ana", section: "Dance", token: "{mother}" },
      { student_id: "b", student_name: "Budi", section: "Math", token: "#N" },
      { student_id: "a", student_name: "Ana", section: "Math", token: "{father}" },
    ])).toEqual([
      { title: "Ana", items: [{ label: "Dance", hint: "{mother}" }, { label: "Math", hint: "{father}" }] },
      { title: "Budi", items: [{ label: "Math", hint: "#N" }] },
    ]);
  });
});
