import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import NarrativeReviewPanel from "#lib/components/class-narrative/NarrativeReviewPanel.svelte";
import NarrativeReturnDialog from "#lib/components/class-narrative/NarrativeReturnDialog.svelte";
import { NarrativeKind, NarrativeRevisionStatus, ReviewBlock } from "#lib/constants/class-narrative.ts";
import { PeriodKind } from "#lib/constants/class-report.ts";
import { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
import type { ClassNarrative } from "#lib/validation/class-narrative.ts";
import { classNarrativeReturnPath, midReportPath } from "#lib/constants/api.ts";
import { mockApi, ok } from "./academic-fixtures.ts";

vi.mock("$app/navigation", () => ({ goto: vi.fn(), afterNavigate: () => undefined }));

const stateOf = (status: string, pending: { key: string; name: string; writers: string[] }[]) => {
  const state = new ClassNarrativeState("class", "2026-12");
  state.narrative = { status, version: 1, summary: null, sees_all: false, progress: { done: 5, total: 5 + pending.length, pending }, subjects: [], can_decide: false, review: { phases: [], phase: null }, delivery: null } as unknown as ClassNarrative;
  return state;
};

describe("the review panel of a narrative", () => {
  it("says nobody can approve while the unit has no review phases for the report or no reviewer left in the phase, only while it waits with the editor", () => {
    const state = stateOf("EDITOR_REVIEW", []);
    state.narrative = { ...state.narrative!, review: { phases: [], phase: 0, blocked: ReviewBlock.NO_PHASES } } as unknown as ClassNarrative;
    const { unmount } = render(NarrativeReviewPanel, { state });
    expect(screen.getByRole("status")).toHaveTextContent("No review phases are set for this report yet");
    unmount();
    const left = stateOf("EDITOR_REVIEW", []);
    left.narrative = { ...left.narrative!, review: { phases: [], phase: 0, blocked: ReviewBlock.NO_REVIEWER_LEFT } } as unknown as ClassNarrative;
    const second = render(NarrativeReviewPanel, { state: left });
    expect(screen.getByRole("status")).toHaveTextContent("Every reviewer of this phase teaches this class, so nobody can approve it");
    second.unmount();
    const unsigned = stateOf("EDITOR_REVIEW", []);
    unsigned.narrative = { ...unsigned.narrative!, review: { phases: [], phase: 1, blocked: ReviewBlock.NO_SIGN_OFF } } as unknown as ClassNarrative;
    const third = render(NarrativeReviewPanel, { state: unsigned });
    expect(screen.getByRole("status")).toHaveTextContent("Nobody is set to sign off this report yet");
    third.unmount();
    const draft = stateOf("DRAFT", []);
    draft.narrative = { ...draft.narrative!, review: { phases: [], phase: null, blocked: ReviewBlock.NO_PHASES } } as unknown as ClassNarrative;
    render(NarrativeReviewPanel, { state: draft });
    expect(screen.queryByText(/No review phases are set/)).toBeNull();
  });

  it("follows a Mid Semester narrative to the guardians as a monthly one: the email, with Resend, and who read it", async () => {
    const CLASS = "6d000000-0000-4000-8000-000000000001";
    const SEMESTER = "6d000000-0000-4000-8000-000000000002";
    mockApi({
      [midReportPath(CLASS, SEMESTER, PeriodKind.MID_SEMESTER)]: [
        ok({
          id: "6d000000-0000-4000-8000-000000000003",
          class: { id: CLASS, name: "Kindergarten A" },
          semester: { id: SEMESTER, name: "Semester 1", position: 1, start_date: "2026-07-01", mid_date: "2026-09-30" },
          status: "APPROVED",
          version: 4,
          pillars: [],
          can_send: false,
          can_submit: false,
          can_review: false,
          not_ready_students: 0,
          reviews: [],
          delivery: { state: "SENT", send_on: "2026-09-30", sent_at: "2026-09-30T02:00:00.000Z", guardian_count: 8, acknowledged_count: 3, notice_waiting: 1, note: null, can_send: false },
          can_resend: true,
        }),
      ],
    });
    const state = new ClassNarrativeState(CLASS, SEMESTER, NarrativeKind.MID_SEMESTER);
    state.narrative = { status: "APPROVED", version: 5, summary: null, sees_all: true, progress: { done: 9, total: 9, pending: [] }, subjects: [], can_decide: false, review: { phases: [], phase: null }, delivery: { state: "SENT", send_on: "2026-09-30", note: null, photos: null, checks: null } } as unknown as ClassNarrative;
    render(NarrativeReviewPanel, { state });

    expect(await screen.findByText("Email Notice")).toBeInTheDocument();
    expect(screen.getByText("Read by Parents")).toBeInTheDocument();
    expect(screen.getByText(/3 of 8/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Resend" })).toBeInTheDocument();
  });

  it("starts with the progress, then who it waits for and the auto-send note, then what happens next once", () => {
    render(NarrativeReviewPanel, { state: stateOf("DRAFT", [{ key: "english", name: "English", writers: ["Guru Mapel TK Ayu"] }]) });

    const panel = screen.getByRole("complementary");
    expect(panel.firstElementChild).toHaveTextContent("5 of 6 Required Sections Done");
    expect(screen.getByText("Waiting for English · Guru Mapel TK Ayu")).toBeInTheDocument();
    expect(screen.getByText("The narrative will be sent automatically when every required section is Done.")).toBeInTheDocument();
    expect(screen.getAllByText("What Happens Next")).toHaveLength(1);
    expect(screen.queryByText("Review Trail")).toBeNull();
  });

  it("keeps the trail in a tab of its own, and has no Revisions tab before any was asked", async () => {
    render(NarrativeReviewPanel, { state: stateOf("EDITOR_REVIEW", []) });

    expect(screen.getAllByRole("tab").map((tab) => tab.textContent?.trim())).toEqual(["Next", "Trail"]);
    await userEvent.click(screen.getByRole("tab", { name: "Trail" }));
    expect(screen.getByText("Review Trail")).toBeInTheDocument();
    expect(screen.queryByText("What Happens Next")).toBeNull();
    expect(screen.getByText("5 of 5 Required Sections Done")).toBeInTheDocument();
  });

  it("opens on the revisions with their count once the narrative was sent back", () => {
    const state = stateOf("REVISION_REQUESTED", []);
    // The homeroom teacher, who writes the summary.
    state.narrative = { ...state.narrative!, summary: { can_write: true } } as unknown as ClassNarrative;
    state.reviews = [{ id: "r1", decision: "REVISION_REQUESTED", comment: "WDYM\nWDMY again", phase: 0, actor_name: "Editor", created_at: "2026-12-14T03:00:00.000Z", items: [
      { id: "r1:0", target: { scope: "SUMMARY" }, comment: "WDYM", status: NarrativeRevisionStatus.OPEN },
      { id: "r1:1", target: { scope: "GENERAL" }, comment: "WDMY again", status: NarrativeRevisionStatus.OPEN },
    ] }];
    render(NarrativeReviewPanel, { state });

    expect(screen.getByRole("tab", { name: /Revisions/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: /Revisions/ })).toHaveTextContent("2");
    expect(screen.getByText("WDYM")).toBeInTheDocument();
  });

  it("names a point on another teacher's subject as information, and opens on what happens next for a writer with nothing to fix", async () => {
    const ENGLISH = "5a000000-0000-4000-8000-000000000002";
    const state = stateOf("REVISION_REQUESTED", [{ key: ENGLISH, name: "English", writers: ["Guru Mapel TK Ayu"] }]);
    state.narrative = { ...state.narrative!, sections: [{ key: ENGLISH, name: "English", writers: ["Guru Mapel TK Ayu"] }] } as unknown as ClassNarrative;
    state.reviews = [{ id: "r1", decision: "REVISION_REQUESTED", comment: "WDYM?", phase: 0, actor_name: "Editor", created_at: "2026-12-14T03:00:00.000Z", items: [
      { id: "r1:0", target: { scope: "SUBJECT", subject_id: ENGLISH, selected_text: "songs and picture books" }, comment: "WDYM?", status: NarrativeRevisionStatus.OPEN },
    ] }];
    render(NarrativeReviewPanel, { state });

    expect(screen.getByRole("tab", { name: /Next/ })).toHaveAttribute("aria-selected", "true");
    await userEvent.click(screen.getByRole("tab", { name: /Revisions/ }));
    expect(screen.getByText("Other Teachers' Sections")).toBeInTheDocument();
    expect(screen.getByText("English · Guru Mapel TK Ayu")).toBeInTheDocument();
    // Nothing to act on: no card to open, no comment of the editor.
    expect(screen.queryByRole("button", { name: /English/ })).toBeNull();
    expect(screen.queryByText("WDYM?")).toBeNull();
  });

  it("drops the auto-send note once the narrative is in review", () => {
    render(NarrativeReviewPanel, { state: stateOf("EDITOR_REVIEW", []) });

    expect(screen.getByText("5 of 5 Required Sections Done")).toBeInTheDocument();
    expect(screen.queryByText(/sent automatically/)).toBeNull();
  });

  it("keeps several waiting sections behind a compact list", async () => {
    render(NarrativeReviewPanel, { state: stateOf("DRAFT", [{ key: "english", name: "English", writers: ["Ayu"] }, { key: "science", name: "Science", writers: ["Rina", "Dian"] }]) });

    await userEvent.click(screen.getByRole("button", { name: "2 Sections" }));
    const dialog = screen.getByRole("dialog", { name: "Required Sections Still Waiting" });
    expect(dialog).toHaveTextContent("Science");
    expect(dialog).toHaveTextContent("Rina, Dian");
  });

  it("shows who decides the words some students have nothing for, by student, and holds Approve until they are filled or sent back", async () => {
    const state = stateOf("EDITOR_REVIEW", []);
    const gaps = [
      { student_id: "a1", student_name: "Budi Santoso", section: "Dance", token: "{mother}" },
      { student_id: "a1", student_name: "Budi Santoso", section: "Homeroom Summary", token: "{father}" },
      { student_id: "a2", student_name: "Citra Dewi", section: "Dance", token: "#N" },
    ];
    state.narrative = { ...state.narrative!, can_decide: true, token_gaps: gaps } as unknown as ClassNarrative;
    render(NarrativeReviewPanel, { state });

    expect(screen.getByText("Some students have nothing for a word of the text:")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "3 Missing Details" }));
    const dialog = screen.getByRole("dialog", { name: "Missing Details" });
    expect(dialog).toHaveTextContent("Budi Santoso");
    expect(dialog).toHaveTextContent("{mother}");
    expect(dialog).toHaveTextContent("Citra Dewi");
    expect(state.decisionBlocked).toBe(true);
    expect(state.decisionHint).toContain("Complete their details in Central");
  });

  it("names the students whose religion nobody wrote for, and holds Approve until Religion is sent back", async () => {
    const state = stateOf("EDITOR_REVIEW", []);
    state.narrative = { ...state.narrative!, can_decide: true, token_gaps: [], religion_gaps: [{ student_id: "a1", student_name: "Putu Wijaya", section: "Religion", religion: "Buddhist" }] } as unknown as ClassNarrative;
    render(NarrativeReviewPanel, { state });

    await userEvent.click(screen.getByRole("button", { name: "1 Student" }));
    const dialog = screen.getByRole("dialog", { name: "Students Without Religion Text" });
    expect(dialog).toHaveTextContent("Putu Wijaya");
    expect(dialog).toHaveTextContent("Buddhist");
    expect(state.decisionBlocked).toBe(true);
    expect(state.decisionHint).toContain("Send Religion back");
    state.revisionItems = [{ target: { scope: "SUBJECT", subject_id: "s1" }, comment: "Write for Putu." }] as unknown as typeof state.revisionItems;
    expect(state.decisionBlocked).toBe(false);
  });

  it("does not add a separate photo check to the editor review", () => {
    const state = stateOf("EDITOR_REVIEW", []);
    state.narrative = { ...state.narrative!, can_decide: true, token_gaps: [], delivery: { state: null, send_on: null, note: null, photos: null, checks: [{ key: "FORMAL", have: 1, total: 2 }] } } as unknown as ClassNarrative;
    render(NarrativeReviewPanel, { state });

    expect(state.decisionBlocked).toBe(false);
    expect(screen.queryByText("Formal Photos 1 of 2")).toBeNull();
  });

  it("does not use the review phase to decide photo readiness", () => {
    const state = stateOf("EDITOR_REVIEW", []);
    const phases = [{ position: 0, name: null, reviewers: [] }, { position: 1, name: "Principal Sign-off", reviewers: [] }];
    state.narrative = { ...state.narrative!, can_decide: true, token_gaps: [], review: { phases, phase: 0 }, delivery: { state: null, send_on: null, note: null, photos: null, checks: [{ key: "FORMAL", have: 1, total: 2 }] } } as unknown as ClassNarrative;
    expect(state.decisionBlocked).toBe(false);
    state.narrative = { ...state.narrative!, review: { phases, phase: 1 } } as unknown as ClassNarrative;
    expect(state.decisionBlocked).toBe(false);
  });

  it("shows nothing of the missing details to who does not decide", () => {
    const state = stateOf("EDITOR_REVIEW", []);
    state.narrative = { ...state.narrative!, can_decide: false, token_gaps: [{ student_id: "a1", student_name: "Budi Santoso", section: "Dance", token: "{mother}" }] } as unknown as ClassNarrative;
    render(NarrativeReviewPanel, { state });

    expect(screen.queryByText(/Missing Details/)).toBeNull();
    expect(state.decisionBlocked).toBe(false);
  });

  describe("Back to Draft", () => {
    afterEach(() => vi.unstubAllGlobals());

    it("asks why in a dialog that says what the guardians keep, opened from where Revise stood rather than the panel", async () => {
      const fetchMock = mockApi({ [classNarrativeReturnPath("class", "2026-12")]: [{ status: 409, body: { errors: "Busy" } }] });
      const state = stateOf("APPROVED", []);
      state.narrative = { ...state.narrative!, can_return: true, version: 4 } as unknown as ClassNarrative;
      render(NarrativeReviewPanel, { state });
      render(NarrativeReturnDialog, { state });
      const user = userEvent.setup();

      // It stands where Revise stood, not in the panel.
      expect(screen.queryByRole("button", { name: "Back to Draft" })).toBeNull();
      state.openReturn();
      const dialog = await screen.findByRole("dialog", { name: "Back to Draft" });

      expect(dialog).toHaveTextContent("Guardians keep the report they were sent until it is approved and sent again.");
      const submit = () => [...dialog.querySelectorAll("button")].find((button) => button.textContent?.trim() === "Back to Draft")!;
      expect(submit()).toBeDisabled();
      await user.type(screen.getByRole("textbox", { name: "Why it goes back" }), "Dance needs new photos.");
      expect(dialog).toHaveTextContent("23/500");
      expect(submit()).toBeEnabled();
      await user.click(submit());

      const post = (fetchMock.mock.calls as unknown as [unknown, RequestInit | undefined][]).find(([url]) => String(url).endsWith("/return"))!;
      expect(JSON.parse(String(post[1]!.body))).toEqual({ reason: "Dance needs new photos.", expected_version: 4 });
    });

    it("is not offered to who may not send it back, nor before it is approved", () => {
      const approved = stateOf("APPROVED", []);
      approved.narrative = { ...approved.narrative!, can_return: false } as unknown as ClassNarrative;
      render(NarrativeReviewPanel, { state: approved });
      expect(screen.queryByRole("button", { name: "Back to Draft" })).toBeNull();
    });
  });
});
