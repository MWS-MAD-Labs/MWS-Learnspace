import { fireEvent, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MockInstance } from "vitest";
import { confirm } from "#lib/stores/confirm.svelte.ts";

import { ApiPath, classStudentsPath, observationCancelPath, observationListPath, ObservationQuery, studentSupportTeachersPath } from "#lib/constants/api.ts";
import { ButtonLabel, ObservationStatusLabel, ObservationText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { ObservationStatus } from "#lib/constants/observation.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { CLASS_ID, mockApi, ok, validClass, validStudent } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { ASSIGNMENT_ID, DEFINITION_ID, OTHER_ASSIGNMENT_ID, STUDENT_ID, TEACHER_PERSON_ID, assignmentItem, definitionItem, listOf } from "./observation-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
vi.mock("$app/navigation", () => ({ goto }));

const { default: ObservationsPage } = await import("../routes/(app)/observations/(overview)/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const FIRST = observationListPath({ [ObservationQuery.PAGE]: "1", [ObservationQuery.SIZE]: "10" });
const IN_PROGRESS = observationListPath({ [ObservationQuery.STATUS]: "IN_PROGRESS", [ObservationQuery.PAGE]: "1", [ObservationQuery.SIZE]: "10" });
const MANAGER = [Permission.USE, Permission.OBSERVATION_READ, Permission.OBSERVATION_MANAGE];
const TEACHER = [Permission.USE, Permission.OBSERVATION_RECORD];

const pending = assignmentItem();
const done = assignmentItem({ id: OTHER_ASSIGNMENT_ID, status: ObservationStatus.COMPLETED, student: { id: STUDENT_ID, nis: null, full_name: "Budi Santoso" } });

const renderAs = (permissions: string[]) => {
  session.user = validMe({ permissions });
  return render(ObservationsPage);
};
const bodyRows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);
const cells = (row: HTMLElement) => within(row).getAllByRole("cell").map((cell) => cell.textContent?.trim());
const calls = (fetch: ReturnType<typeof vi.fn>, method: string) => fetch.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === method);
const menuItems = async (name: string) => {
  await userEvent.click(screen.getByRole("button", { name }));
  return screen.getAllByRole("menuitem").map((item) => item.textContent?.trim());
};
const chooseOption = async (scope: HTMLElement, label: RegExp, option: string) => {
  await userEvent.click(within(scope).getByRole("button", { name: label }));
  await userEvent.click(screen.getByRole("option", { name: option }));
};

describe("/observations", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-03T03:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
    session.user = null;
    toast.clear();
    goto.mockClear();
    vi.unstubAllGlobals();
  });

  describe("the list", () => {
    it("shows one value per cell and the status as a badge", async () => {
      mockApi({ [FIRST]: [ok(listOf([pending, done]))] });
      renderAs(TEACHER);

      await screen.findByRole("table");
      expect(bodyRows().map((row) => cells(row))).toEqual([
        ["Alya Putri", "2400001", "FEDC Sample v1", "Rina Teacher", "2026-11-20", ObservationStatusLabel.PENDING, ""],
        ["Budi Santoso", "-", "FEDC Sample v1", "Rina Teacher", "2026-11-20", ObservationStatusLabel.COMPLETED, ""],
      ]);
    });

    it("says so when there is nothing", async () => {
      mockApi({ [FIRST]: [ok(listOf([]))] });
      renderAs(TEACHER);
      expect(await screen.findByText(ObservationText.EMPTY)).toBeInTheDocument();
    });

    it("asks the server for the chosen status, from the first page", async () => {
      const fetch = mockApi({ [FIRST]: [ok(listOf([pending]))], [IN_PROGRESS]: [ok(listOf([]))] });
      renderAs(TEACHER);
      await screen.findByRole("table");

      await chooseOption(document.body, /Status/, ObservationStatusLabel.IN_PROGRESS);

      await screen.findByText(ObservationText.EMPTY);
      expect(fetch.mock.calls.map(([input]) => String(input))).toContain(IN_PROGRESS);
    });

    it("pages with the server paging", async () => {
      const second = observationListPath({ [ObservationQuery.PAGE]: "2", [ObservationQuery.SIZE]: "10" });
      const fetch = mockApi({
        [FIRST]: [ok(listOf([pending], { total: 12, total_pages: 2 }))],
        [second]: [ok(listOf([done], { page: 2, total: 12, total_pages: 2 }))],
      });
      renderAs(TEACHER);
      await screen.findByRole("table");

      await userEvent.click(screen.getByRole("button", { name: /next/i }));

      expect(await screen.findByText("Budi Santoso")).toBeInTheDocument();
      expect(fetch.mock.calls.map(([input]) => String(input))).toContain(second);
    });

    it("goes back to the first page when the status changes", async () => {
      const second = observationListPath({ [ObservationQuery.PAGE]: "2", [ObservationQuery.SIZE]: "10" });
      const fetch = mockApi({
        [FIRST]: [ok(listOf([pending], { total: 12, total_pages: 2 }))],
        [second]: [ok(listOf([done], { page: 2, total: 12, total_pages: 2 }))],
        [IN_PROGRESS]: [ok(listOf([]))],
      });
      renderAs(TEACHER);
      await screen.findByRole("table");
      await userEvent.click(screen.getByRole("button", { name: /next/i }));
      await screen.findByText("Budi Santoso");

      await chooseOption(document.body, /Status/, ObservationStatusLabel.IN_PROGRESS);

      await screen.findByText(ObservationText.EMPTY);
      const urls = fetch.mock.calls.map(([input]) => String(input));
      expect(urls.at(-1)).toBe(IN_PROGRESS);
      expect(urls.at(-1)).toContain("page=1");
    });

    it("shows the failure state and tries again", async () => {
      mockApi({ [FIRST]: [{ status: 500, body: {} }, ok(listOf([pending]))] });
      renderAs(TEACHER);

      await userEvent.click(await screen.findByRole("button", { name: ButtonLabel.TRY_AGAIN }));
      expect(await screen.findByRole("table")).toBeInTheDocument();
    });

    it("shows no access when the server refuses", async () => {
      mockApi({ [FIRST]: [{ status: 403, body: {} }] });
      renderAs(TEACHER);
      expect(await screen.findByText(ObservationText.FORBIDDEN_TITLE)).toBeInTheDocument();
    });
  });

  describe("row actions", () => {
    it("lets a teacher who only records open an observation, nothing else", async () => {
      mockApi({ [FIRST]: [ok(listOf([pending]))] });
      renderAs(TEACHER);
      await screen.findByRole("table");

      expect(await menuItems(`${ObservationText.ROW_ACTIONS}: Alya Putri, FEDC Sample`)).toEqual([ObservationText.OPEN]);
      expect(screen.queryByRole("button", { name: ObservationText.ASSIGN })).toBeNull();
    });

    it("lets a manager open, see the student history and cancel an open one", async () => {
      mockApi({ [FIRST]: [ok(listOf([pending, done]))] });
      renderAs(MANAGER);
      await screen.findByRole("table");

      expect(await menuItems(`${ObservationText.ROW_ACTIONS}: Alya Putri, FEDC Sample`)).toEqual([ObservationText.OPEN, ObservationText.HISTORY, ObservationText.CANCEL_ACTION]);
    });

    it("offers no cancel on a completed observation", async () => {
      mockApi({ [FIRST]: [ok(listOf([done]))] });
      renderAs(MANAGER);
      await screen.findByRole("table");

      expect(await menuItems(`${ObservationText.ROW_ACTIONS}: Budi Santoso, FEDC Sample`)).toEqual([ObservationText.OPEN, ObservationText.HISTORY]);
    });

    it("goes to the observation and to the student history", async () => {
      mockApi({ [FIRST]: [ok(listOf([pending]))] });
      renderAs(MANAGER);
      await screen.findByRole("table");
      const menu = `${ObservationText.ROW_ACTIONS}: Alya Putri, FEDC Sample`;

      await userEvent.click(screen.getByRole("button", { name: menu }));
      await userEvent.click(screen.getByRole("menuitem", { name: ObservationText.OPEN }));
      expect(goto).toHaveBeenLastCalledWith(`/observations/${ASSIGNMENT_ID}`);

      await userEvent.click(screen.getByRole("button", { name: menu }));
      await userEvent.click(screen.getByRole("menuitem", { name: ObservationText.HISTORY }));
      expect(goto).toHaveBeenLastCalledWith(`/observations/students/${STUDENT_ID}`);
    });
  });

  describe("cancelling", () => {
    const openCancel = async () => {
      await screen.findByRole("table");
      await userEvent.click(screen.getByRole("button", { name: `${ObservationText.ROW_ACTIONS}: Alya Putri, FEDC Sample` }));
      await userEvent.click(screen.getByRole("menuitem", { name: ObservationText.CANCEL_ACTION }));
      return screen.getByRole("dialog");
    };

    it("needs a reason, sends it, and reloads the list", async () => {
      const fetch = mockApi({
        [FIRST]: [ok(listOf([pending])), ok(listOf([assignmentItem({ status: ObservationStatus.CANCELLED })]))],
        [observationCancelPath(ASSIGNMENT_ID)]: [ok(assignmentItem({ status: ObservationStatus.CANCELLED }))],
      });
      renderAs(MANAGER);
      const dialog = await openCancel();

      expect(within(dialog).getByRole("button", { name: ObservationText.CANCEL_CONFIRM })).toBeDisabled();
      expect(calls(fetch, "POST")).toHaveLength(0);

      await fireEvent.input(within(dialog).getByLabelText(ObservationText.REASON_LABEL), { target: { value: "Student left" } });
      await userEvent.click(within(dialog).getByRole("button", { name: ObservationText.CANCEL_CONFIRM }));

      await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
      expect(JSON.parse(String((calls(fetch, "POST")[0]![1] as RequestInit).body))).toEqual({ reason: "Student left" });
      await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain(ObservationText.CANCELLED));
      expect(await screen.findByText(ObservationStatusLabel.CANCELLED)).toBeInTheDocument();
    });

    it("limits the reason and shows the count", async () => {
      mockApi({ [FIRST]: [ok(listOf([pending]))] });
      renderAs(MANAGER);
      const dialog = await openCancel();

      const reason = within(dialog).getByLabelText(ObservationText.REASON_LABEL);
      expect(reason).toHaveAttribute("maxlength", String(LIMITS.OBSERVATION_CANCEL_REASON_MAX));
      expect(within(dialog).getByText(`0/${LIMITS.OBSERVATION_CANCEL_REASON_MAX}`)).toBeInTheDocument();
    });

    it("shows what the server refused and keeps the dialog", async () => {
      mockApi({ [FIRST]: [ok(listOf([pending]))], [observationCancelPath(ASSIGNMENT_ID)]: [{ status: 409, body: { errors: "Already done" } }] });
      renderAs(MANAGER);
      const dialog = await openCancel();

      await fireEvent.input(within(dialog).getByLabelText(ObservationText.REASON_LABEL), { target: { value: "Why" } });
      await userEvent.click(within(dialog).getByRole("button", { name: ObservationText.CANCEL_CONFIRM }));

      expect(await within(dialog).findByText("Already done")).toBeInTheDocument();
    });
  });

  describe("assigning", () => {
    // Saving asks first; these tests answer yes.
    let ask: MockInstance<typeof confirm.ask>;
    beforeEach(() => {
      ask = vi.spyOn(confirm, "ask").mockResolvedValue(true);
    });
    afterEach(() => ask.mockRestore());

    const lookups = {
      [ApiPath.CLASSES]: [ok([validClass()])],
      [ApiPath.OBSERVATION_DEFINITIONS]: [ok([definitionItem(), definitionItem({ id: "0d3f0000-0000-4000-8000-000000000009", version: 2, published: false })])],
      [classStudentsPath(CLASS_ID)]: [ok([validStudent({ id: STUDENT_ID })])],
      [studentSupportTeachersPath(STUDENT_ID)]: [ok([{ person_id: TEACHER_PERSON_ID, name: "Rina Teacher", email: "rina@millennia21.id" }])],
    };

    it("picks a class, a student, the only teacher and a published instrument, then assigns", async () => {
      const fetch = mockApi({ [FIRST]: [ok(listOf([]))], ...lookups, [ApiPath.OBSERVATION_ASSIGNMENTS]: [{ status: 201, body: { data: pending } }] });
      renderAs(MANAGER);
      await screen.findByText(ObservationText.EMPTY);

      await userEvent.click(screen.getByRole("button", { name: ObservationText.ASSIGN }));
      const dialog = screen.getByRole("dialog");
      await chooseOption(dialog, /^Class/, "Grade 1 Alpha");
      await chooseOption(dialog, /^Student/, "Alya Putri");
      await vi.waitFor(() => expect(within(dialog).getByRole("button", { name: /Teacher/ })).toHaveTextContent("Rina Teacher"));
      await userEvent.click(within(dialog).getByRole("button", { name: /^Instrument/ }));
      expect(screen.getAllByRole("option").map((option) => option.textContent?.trim())).toEqual(["FEDC Sample v1"]);
      await userEvent.click(screen.getByRole("option", { name: "FEDC Sample v1" }));
      await fireEvent.input(within(dialog).getByLabelText(ObservationText.DUE_LABEL), { target: { value: "2026-11-20" } });
      // It says what goes to whom by when; no sends nothing.
      ask.mockResolvedValueOnce(false);
      await userEvent.click(within(dialog).getByRole("button", { name: ObservationText.ASSIGN_SAVE }));
      expect(ask).toHaveBeenLastCalledWith(expect.objectContaining({ title: ObservationText.ASSIGN_CONFIRM_TITLE, message: expect.stringMatching(/for Alya Putri goes to Rina Teacher, due Fri, 20 Nov 2026\./) }));
      expect(calls(fetch, "POST")).toHaveLength(0);
      await userEvent.click(within(dialog).getByRole("button", { name: ObservationText.ASSIGN_SAVE }));

      await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
      expect(JSON.parse(String((calls(fetch, "POST")[0]![1] as RequestInit).body))).toEqual({
        student_id: STUDENT_ID,
        definition_id: DEFINITION_ID,
        assigned_to_person_id: TEACHER_PERSON_ID,
        due_date: "2026-11-20",
        notes: null,
      });
      await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain(ObservationText.ASSIGNED));
    });

    it("cannot save before every field is filled, and refuses a due date in the past", async () => {
      const fetch = mockApi({ [FIRST]: [ok(listOf([]))], ...lookups });
      renderAs(MANAGER);
      await screen.findByText(ObservationText.EMPTY);
      await userEvent.click(screen.getByRole("button", { name: ObservationText.ASSIGN }));
      const dialog = screen.getByRole("dialog");

      expect(within(dialog).getByRole("button", { name: ObservationText.ASSIGN_SAVE })).toBeDisabled();
      await fireEvent.input(within(dialog).getByLabelText(ObservationText.DUE_LABEL), { target: { value: "2026-11-01" } });
      expect(await within(dialog).findByText(ObservationText.PICK_ALL)).toBeInTheDocument();
      expect(calls(fetch, "POST")).toHaveLength(0);
    });

    it("says when a student has no support teacher", async () => {
      mockApi({ [FIRST]: [ok(listOf([]))], ...lookups, [studentSupportTeachersPath(STUDENT_ID)]: [ok([])] });
      renderAs(MANAGER);
      await screen.findByText(ObservationText.EMPTY);
      await userEvent.click(screen.getByRole("button", { name: ObservationText.ASSIGN }));
      const dialog = screen.getByRole("dialog");

      await chooseOption(dialog, /^Class/, "Grade 1 Alpha");
      await chooseOption(dialog, /^Student/, "Alya Putri");

      expect(await within(dialog).findByText(ObservationText.NO_TEACHERS)).toBeInTheDocument();
    });

    it("shows what the server refused", async () => {
      mockApi({ [FIRST]: [ok(listOf([]))], ...lookups, [ApiPath.OBSERVATION_ASSIGNMENTS]: [{ status: 409, body: { errors: "Already open" } }] });
      renderAs(MANAGER);
      await screen.findByText(ObservationText.EMPTY);
      await userEvent.click(screen.getByRole("button", { name: ObservationText.ASSIGN }));
      const dialog = screen.getByRole("dialog");
      await chooseOption(dialog, /^Class/, "Grade 1 Alpha");
      await chooseOption(dialog, /^Student/, "Alya Putri");
      await vi.waitFor(() => expect(within(dialog).getByRole("button", { name: /Teacher/ })).toHaveTextContent("Rina Teacher"));
      await chooseOption(dialog, /^Instrument/, "FEDC Sample v1");
      await fireEvent.input(within(dialog).getByLabelText(ObservationText.DUE_LABEL), { target: { value: "2026-11-20" } });
      await userEvent.click(within(dialog).getByRole("button", { name: ObservationText.ASSIGN_SAVE }));

      expect(await within(dialog).findByText("Already open")).toBeInTheDocument();
    });

    it("offers no assign button without the manage permission", async () => {
      mockApi({ [FIRST]: [ok(listOf([]))] });
      renderAs([Permission.USE, Permission.OBSERVATION_READ]);
      await screen.findByText(ObservationText.EMPTY);
      expect(screen.queryByRole("button", { name: ObservationText.ASSIGN })).toBeNull();
    });
  });
});
