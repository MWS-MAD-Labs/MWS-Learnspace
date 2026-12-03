import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NarrativeKind, NarrativeStatus } from "#lib/constants/class-narrative.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { ClassNarrativeEditsState } from "#lib/stores/class-narrative-edits.svelte.ts";
import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
import { session } from "#lib/stores/session.svelte.ts";
import { validMe } from "./auth-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));

const { default: Card } = await import("#lib/components/class-narrative/NarrativeEdits.svelte");

const ANA = "a0000000-0000-4000-8000-000000000001";
const row = { id: "e0000000-0000-4000-8000-000000000001", student: { id: ANA, full_name: "Ana Lestari" }, subject_name: null, field: "highlights", reason: "She led it.", text: "Ana led the project.", edited_by_name: "Wali Kelas", created_at: "" };

const make = (status: NarrativeStatus | null, rows: unknown[] = [row]) => {
  const state = { kind: NarrativeKind.MONTHLY, narrative: { status, subjects: [] }, students: [{ id: ANA, full_name: "Ana Lestari" }] } as unknown as ClassNarrativeState;
  const edits = new ClassNarrativeEditsState("c", "2026-11", state);
  edits.rows = rows as never;
  return { state, edits };
};

describe("the card of the parts written for students", () => {
  beforeEach(() => {
    session.user = { ...validMe(), permissions: [Permission.USE, Permission.REPORT_READ, Permission.REPORT_WRITE] };
  });
  afterEach(() => vi.unstubAllGlobals());

  it("lists each part as rows, with a button to write one that opens the form and a reset for each", async () => {
    const { state, edits } = make(NarrativeStatus.DRAFT);
    render(Card, { state, edits });
    expect(screen.getByText("Ana Lestari")).toBeInTheDocument();
    expect(screen.getByText("She led it.")).toBeInTheDocument();
    expect(screen.getByText("Wali Kelas")).toBeInTheDocument();
    expect(screen.getByText("Ana led the project.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Edit: Ana Lestari, Highlights" }));
    expect(edits.editing).not.toBeNull();
    edits.closeForm();
    expect(screen.getByRole("button", { name: "Reset to Narrative: Ana Lestari" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Add Student" }));
    expect(edits.open).toBe(true);
  });

  it("shows one block for each student with parts, and a reset only on a block that has some", () => {
    const other = { ...row, id: "e0000000-0000-4000-8000-000000000002", student: { id: "a0000000-0000-4000-8000-000000000002", full_name: "Budi Santoso" }, field: "closing" };
    const { state, edits } = make(NarrativeStatus.DRAFT, [row, { ...row, id: "e0000000-0000-4000-8000-000000000003", field: "closing" }, other]);
    render(Card, { state, edits });
    expect(screen.getAllByRole("heading", { level: 3 }).map((node) => node.textContent)).toEqual(["Ana Lestari", "Budi Santoso"]);
    expect(screen.getByText("2 parts")).toBeInTheDocument();
    expect(screen.getByText("1 part")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /Reset to Narrative/ })).toHaveLength(2);
  });

  it("says in one line that nothing is written yet", () => {
    const { state, edits } = make(null, []);
    render(Card, { state, edits });
    expect(screen.getByText("No part has been written for a single student.")).toBeInTheDocument();
  });

  it("is only a list while the editor holds the narrative or after it is approved", () => {
    for (const status of [NarrativeStatus.EDITOR_REVIEW, NarrativeStatus.APPROVED]) {
      const { state, edits } = make(status);
      const { unmount } = render(Card, { state, edits });
      expect(screen.getByText("Ana Lestari")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Add Student" })).toBeNull();
      expect(screen.queryByRole("button", { name: /Reset to Narrative/ })).toBeNull();
      expect(screen.queryByRole("button", { name: /^Edit:/ })).toBeNull();
      unmount();
    }
  });
});
