import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NarrativeKind, NarrativeStatus, SUMMARY_KEY } from "#lib/constants/class-narrative.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { ClassNarrativeEditsState } from "#lib/stores/class-narrative-edits.svelte.ts";
import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
import { session } from "#lib/stores/session.svelte.ts";
import { validMe } from "./auth-fixtures.ts";


const { default: Sheet } = await import("#lib/components/class-narrative/NarrativeEditsSheet.svelte");

const ANA = "a0000000-0000-4000-8000-000000000001";
const row = { id: "e0000000-0000-4000-8000-000000000001", student: { id: ANA, full_name: "Ana Lestari" }, subject_name: null, field: "highlights", reason: "She led it.", text: "Ana led the project.", edited_by_name: "Wali Kelas", created_at: "" };
const draft = { focus: "", objectives: [], groups: [{ level: 3, is_rest: true, student_ids: [], texts: { highlights: "{student_name} explored shapes." } }] };

const make = (status: NarrativeStatus | null, rows: (typeof row)[] = [row]) => {
  const state = { kind: NarrativeKind.MONTHLY, month: "2026-11", narrative: { status, subjects: [], summary: { can_write: true } }, students: [{ id: ANA, full_name: "Ana Lestari" }], draft: (key: string) => (key === SUMMARY_KEY ? draft : { focus: "", objectives: [], groups: [] }) } as unknown as ClassNarrativeState;
  const edits = new ClassNarrativeEditsState("c", "2026-11", state);
  edits.rows = rows as never;
  if (rows[0]) edits.show(rows[0] as never);
  return { state, edits };
};

describe("the page of the parts written for one student", () => {
  beforeEach(() => {
    session.user = { ...validMe(), permissions: [Permission.USE, Permission.REPORT_READ, Permission.REPORT_WRITE] };
  });
  afterEach(() => vi.unstubAllGlobals());

  it("shows one part in a form, with the text the class gets beside it to compare, and Add starts on the first student and part", async () => {
    const { state, edits } = make(NarrativeStatus.DRAFT);
    render(Sheet, { state, edits });
    expect(screen.getByRole("heading", { level: 2 }).textContent).toContain("Student Edits");
    expect(screen.getByLabelText(/New Text for Ana/)).toHaveValue("Ana led the project.");
    expect(screen.getByLabelText(/Reason/)).toHaveValue("She led it.");
    expect(screen.getByText("{student_name}")).toHaveAttribute("title", "Full Name");
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Remove" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Add Student Edit" }));
    // Add starts on the first student and part: Ana already has words for it, so they are brought in.
    expect([edits.studentId, edits.field, edits.text]).toEqual([ANA, "highlights", "Ana led the project."]);
    expect(screen.getByRole("button", { name: "Remove" })).toBeInTheDocument();
  });

  it("says in one line that nothing is written yet", () => {
    const { state, edits } = make(null, []);
    render(Sheet, { state, edits });
    expect(screen.getByText("No part has been written for a single student.")).toBeInTheDocument();
  });

  it("is read as it stands while the editor holds the narrative or after it is approved", () => {
    for (const status of [NarrativeStatus.EDITOR_REVIEW, NarrativeStatus.APPROVED]) {
      const { state, edits } = make(status);
      const { unmount } = render(Sheet, { state, edits });
      expect(screen.getByLabelText(/New Text for Ana/)).toBeDisabled();
      expect(screen.queryByRole("button", { name: "Add Student Edit" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
      unmount();
    }
  });
});
