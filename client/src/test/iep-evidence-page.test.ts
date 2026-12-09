import { render, screen, within } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { iepEvidenceWeekPath, iepEvidenceWeeksPath } from "#lib/constants/api.ts";
import { IepEvidenceState } from "#lib/constants/iep.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { THIS_WEEK, evidenceEntry, evidenceGoal, evidenceWeek, evidenceWeeks } from "./iep-evidence-fixtures.ts";
import { PLAN_ID } from "./iep-fixtures.ts";
import { weekProgress, weeklyGoalRows } from "#lib/utils/iep-evidence.ts";

const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto, afterNavigate: () => undefined }));
vi.mock("$app/state", () => ({ page: { params: { id: "5d2c0000-0000-4000-8000-000000000001" }, url: new URL("http://app.test/iep") } }));

const { default: EvidencePageRoute } = await import("#lib/components/iep/IepWeekDocument.svelte");
const { default: Harness } = await import("./harness/IepStudentContextHarness.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const READER = [Permission.USE, Permission.IEP_READ];
const SECOND = "7a000000-0000-4000-8000-0000000000c2";

async function open(week = evidenceWeek()) {
  mockApi({
    [iepEvidenceWeekPath(PLAN_ID, THIS_WEEK)]: [ok(week)],
    [iepEvidenceWeeksPath(PLAN_ID)]: [ok(evidenceWeeks([{ week_starting: THIS_WEEK, state: IepEvidenceState.NOT_STARTED, version: 0, entry_count: 0, submitted_at: null }]))],
  });
  session.user = validMe({ permissions: READER });
  render(Harness, { component: EvidencePageRoute });
  await screen.findByRole("heading", { name: "IEP Weekly" });
}

afterEach(() => {
  session.user = null;
});

describe("where the week stands", () => {
  it("tells the review of the coordinator once the week was sent, else how far it is written", () => {
    expect(weekProgress({ state: IepEvidenceState.DRAFT, review_status: null }).label).toBe("Draft");
    expect(weekProgress({ state: IepEvidenceState.SUBMITTED, review_status: "IN_REVIEW" }).label).toBe("In Review");
    expect(weekProgress({ state: IepEvidenceState.DRAFT, review_status: "REVISION_REQUESTED" }).label).toBe("Revision Requested");
    expect(weekProgress({ state: IepEvidenceState.SUBMITTED, review_status: "APPROVED" }).label).toBe("Approved");
  });

  it("makes a row for each goal and for an entry of a goal no longer active", () => {
    const rows = weeklyGoalRows({ goals: [evidenceGoal()], entries: [evidenceEntry(), evidenceEntry({ id: "e2", goal_id: SECOND, goal_text: "Achieved goal", achievement_confirmed: true })] });
    expect(rows).toHaveLength(2);
    expect(rows[1]).toMatchObject({ number: null, goal: "Achieved goal", achieved: true });
  });
});

describe("/iep/students/[id]/evidence, to read", () => {
  it("shows the goals as a table with each goal under the one before, and the notes with the points for the home", async () => {
    await open(evidenceWeek({ can_write: false, entries: [evidenceEntry()], strengths: "Warm and eager", challenges: "A reminder at the door", home_school_points: ["Practise names at dinner", "Read together"], review_status: "APPROVED", state: IepEvidenceState.SUBMITTED }));

    expect(screen.getByText("Approved")).toBeInTheDocument();
    expect(screen.getByText("Goal")).toBeInTheDocument();
    expect(screen.getByText("Greets a classmate by name")).toBeInTheDocument();
    expect(screen.getByText("Greeted two classmates with a prompt")).toBeInTheDocument();
    expect(screen.getByText("Warm and eager")).toBeInTheDocument();
    expect(screen.getByText("Practise names at dinner")).toBeInTheDocument();
    expect(screen.getByText("Read together")).toBeInTheDocument();
  });

  it("has nothing to write in a week that is locked: no submit, no discard, no edit, no box to add a photo", async () => {
    await open(evidenceWeek({ can_write: false, entries: [evidenceEntry()] }));

    for (const name of [/Submit/, /Save/, /Discard/, /Edit Section/, /Choose Photo/]) expect(screen.queryByRole("button", { name })).toBeNull();
    expect(screen.queryByLabelText("Choose Photo")).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("says what the coordinator asked to put right when the week was sent back", async () => {
    await open(evidenceWeek({ review_status: "REVISION_REQUESTED", review_note: "Make the strategy concrete" }));

    expect(screen.getByText("Revision Requested")).toBeInTheDocument();
    expect(screen.getByText(/Make the strategy concrete/)).toBeInTheDocument();
  });

  it("shows the photos of the week to look at, with nothing to take away", async () => {
    await open(evidenceWeek({ attachments: [{ id: "a7a70000-0000-4000-8000-000000000001", name: "work.png", content_type: "PNG", size_bytes: 2048, created_at: "2026-11-03T02:00:00.000Z", uploaded_by: "sari@millennia21.id", can_delete: true }] as never }));

    expect(within(screen.getByRole("list", { name: "Photos of this week" })).getByText("work.png")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Remove Photo/ })).toBeNull();
  });
});
