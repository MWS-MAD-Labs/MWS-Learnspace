import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { attendanceCorrectionActionPath, attendanceCorrectionsPath, CorrectionQuery } from "#lib/constants/api.ts";
import { AttendanceCorrectionStatus, AttendanceStatus, CorrectionScope, CorrectionView } from "#lib/constants/attendance.ts";
import { AttendanceRequestText } from "#lib/constants/copy.ts";
import { AttendanceRequestsState } from "#lib/stores/attendance-requests.svelte.ts";
import type { AttendanceCorrection } from "#lib/validation/attendance.ts";
import { mockApi, ok } from "./academic-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));

const { default: RequestsPage } = await import("#lib/components/attendance-requests/AttendanceRequestsPage.svelte");
const ID = "81a10000-0000-4000-8000-000000000001";
const listPath = (scope: CorrectionScope, view = CorrectionView.PENDING) => attendanceCorrectionsPath({
  [CorrectionQuery.SCOPE]: scope, [CorrectionQuery.VIEW]: view, [CorrectionQuery.PAGE]: "1", [CorrectionQuery.SIZE]: "10",
});
const item = (overrides: Partial<AttendanceCorrection> = {}): AttendanceCorrection => ({
  id: ID, status: AttendanceCorrectionStatus.PENDING, created_at: "2026-11-04T01:00:00.000Z", decided_at: null, decision_note: null,
  attendance_date: "2026-11-03", class: { id: "7c1e0000-0000-4000-8000-000000000001", name: "Grade 1 Alpha" },
  student: { id: "5d2c0000-0000-4000-8000-000000000001", nis: "2400001", full_name: "Alya Putri" },
  previous: { status: AttendanceStatus.PRESENT, minutes_late: null, notes: null },
  proposed: { status: AttendanceStatus.SICK, minutes_late: null, notes: "Flu" }, reason: "Parent called",
  requested_by: { email: "teacher@millennia21.id", full_name: "Test Teacher" }, decided_by: null,
  can_cancel: true, can_decide: false, seen: true, ...overrides,
});
const list = (items: AttendanceCorrection[]) => ({ items, paging: { page: 1, size: 10, total: items.length, total_pages: 1 } });

afterEach(() => vi.unstubAllGlobals());

describe("Attendance Requests", () => {
  it("lists my pending requests and cancels one", async () => {
    const cancelled = item({ status: AttendanceCorrectionStatus.CANCELLED, can_cancel: false });
    const fetch = mockApi({ [listPath(CorrectionScope.MINE)]: [ok(list([item()])), ok(list([]))], [attendanceCorrectionActionPath(ID, "cancel")]: [ok(cancelled)], "/api/attendance/corrections/seen": [ok({ updated: 0 })] });
    render(RequestsPage, { requests: new AttendanceRequestsState(CorrectionScope.MINE) });
    await screen.findByRole("table");

    await userEvent.click(screen.getByRole("button", { name: `${AttendanceRequestText.ROW_ACTIONS}: Alya Putri` }));
    await userEvent.click(screen.getByRole("menuitem", { name: AttendanceRequestText.CANCEL }));

    await vi.waitFor(() => expect(fetch.mock.calls.some(([url]) => String(url).endsWith(attendanceCorrectionActionPath(ID, "cancel")))).toBe(true));
    expect(await screen.findByText(AttendanceRequestText.EMPTY_PENDING)).toBeInTheDocument();
  });

  it("requires a note to reject a request under review", async () => {
    const pending = item({ can_cancel: false, can_decide: true });
    mockApi({ [listPath(CorrectionScope.REVIEW)]: [ok(list([pending]))] });
    render(RequestsPage, { requests: new AttendanceRequestsState(CorrectionScope.REVIEW) });
    await screen.findByRole("table");

    await userEvent.click(screen.getByRole("button", { name: `${AttendanceRequestText.ROW_ACTIONS}: Alya Putri` }));
    await userEvent.click(screen.getByRole("menuitem", { name: AttendanceRequestText.REJECT }));
    const dialog = screen.getByRole("dialog", { name: AttendanceRequestText.REJECT_TITLE });
    const note = within(dialog).getByRole("textbox", { name: AttendanceRequestText.NOTE });
    await userEvent.type(note, "x");
    await userEvent.clear(note);

    expect(within(dialog).getByText(AttendanceRequestText.NOTE_REQUIRED)).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: AttendanceRequestText.REJECT })).toBeDisabled();
  });
});
