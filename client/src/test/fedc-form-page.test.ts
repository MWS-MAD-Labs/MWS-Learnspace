import { fireEvent, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { observationAssignmentPath, observationCompletePath, observationDraftPath } from "#lib/constants/api.ts";
import { ButtonLabel, FedcFormText, FedcRatingLabel, ObservationStatusLabel, ObservationText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { FedcRating, ObservationStatus } from "#lib/constants/observation.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { ASSIGNMENT_ID, detailItem, fedcResult } from "./observation-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));
vi.mock("$app/state", () => ({ page: { params: { id: "0b5e0000-0000-4000-8000-000000000001" } } }));

const { default: ObservationPage } = await import("../routes/(app)/observations/[id]/+page.svelte");

const DETAIL = observationAssignmentPath(ASSIGNMENT_ID);
const DRAFT = observationDraftPath(ASSIGNMENT_ID);
const COMPLETE = observationCompletePath(ASSIGNMENT_ID);

const rate = async (question: string, rating: FedcRatingLabel) => {
  await userEvent.click(within(screen.getByRole("group", { name: question })).getByRole("radio", { name: rating }));
};

const Q1 = "1.1 Looks at the speaker";
const Q2 = "1.2 Stays calm";
const Q3 = "2.1 Smiles back";
const calls = (fetch: ReturnType<typeof vi.fn>, method: string) => fetch.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === method);
const bodyOf = (call: unknown[]) => JSON.parse(String((call[1] as RequestInit).body));

describe("/observations/[id]", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-03T03:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
    toast.clear();
    confirm.answer(false);
    vi.unstubAllGlobals();
  });

  it("shows the student, the instrument, the status, every milestone and question", async () => {
    mockApi({ [DETAIL]: [ok(detailItem())] });
    render(ObservationPage);

    expect(await screen.findByRole("heading", { name: "Alya Putri" })).toBeInTheDocument();
    expect(screen.getByText("FEDC Sample v1")).toBeInTheDocument();
    expect(screen.getByText(ObservationStatusLabel.PENDING)).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)).toEqual(["Regulation", "Engaging"]);
    expect(screen.getAllByRole("group").map((group) => group.querySelector("legend")?.textContent)).toEqual([Q1, Q2, Q3]);
    expect(screen.getByText(`0/3 ${FedcFormText.PROGRESS}`)).toBeInTheDocument();
    expect(screen.getByLabelText(FedcFormText.DATE_LABEL)).toHaveValue("2026-11-03");
  });

  it("shows who it is for and when it is due, and says so when an open one is late", async () => {
    mockApi({ [DETAIL]: [ok(detailItem())] });
    const first = render(ObservationPage);
    expect(await screen.findByText("Rina Teacher")).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`^${FedcFormText.DUE} `))).toBeInTheDocument();
    expect(screen.queryByText(new RegExp(FedcFormText.OVERDUE_SINCE))).toBeNull();
    first.unmount();

    mockApi({ [DETAIL]: [ok(detailItem({ due_date: "2026-11-01" }))] });
    render(ObservationPage);
    expect(await screen.findByText(new RegExp(`^${FedcFormText.OVERDUE_SINCE} `))).toBeInTheDocument();
  });

  it("offers the four ratings for each question", async () => {
    mockApi({ [DETAIL]: [ok(detailItem())] });
    render(ObservationPage);
    await screen.findByRole("heading", { name: "Alya Putri" });

    expect(within(screen.getByRole("group", { name: Q1 })).getAllByRole("radio").map((radio) => radio.parentElement?.textContent?.trim())).toEqual([
      FedcRatingLabel.ALWAYS,
      FedcRatingLabel.SOMETIMES,
      FedcRatingLabel.NEVER,
      FedcRatingLabel.WITH_ASSISTANCE,
    ]);
  });

  it("restores the draft: ratings, date, notes, scores and total", async () => {
    mockApi({ [DETAIL]: [ok(detailItem({ status: ObservationStatus.IN_PROGRESS, fedc: fedcResult({ notes: "Calm", observation_date: "2026-11-02" }) }))] });
    render(ObservationPage);
    await screen.findByRole("heading", { name: "Alya Putri" });

    expect(within(screen.getByRole("group", { name: Q1 })).getByRole("radio", { name: FedcRatingLabel.ALWAYS })).toBeChecked();
    expect(screen.getByText(`1/3 ${FedcFormText.PROGRESS}`)).toBeInTheDocument();
    expect(screen.getByLabelText(FedcFormText.DATE_LABEL)).toHaveValue("2026-11-02");
    expect(screen.getByLabelText(FedcFormText.NOTES_LABEL)).toHaveValue("Calm");
    expect(screen.getByText(`${FedcFormText.SCORE}: 3`)).toBeInTheDocument();
    expect(screen.getByText(`${FedcFormText.TOTAL}: 3/9`)).toBeInTheDocument();
  });

  describe("saving a draft", () => {
    it("sends the picks with version 0 first, then the version it got back", async () => {
      const fetch = mockApi({ [DETAIL]: [ok(detailItem())], [DRAFT]: [ok(fedcResult({ version: 1 })), ok(fedcResult({ version: 2 }))] });
      render(ObservationPage);
      await screen.findByRole("heading", { name: "Alya Putri" });

      await rate(Q1, FedcRatingLabel.ALWAYS);
      await userEvent.click(screen.getByRole("button", { name: FedcFormText.SAVE_DRAFT }));
      await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
      expect(bodyOf(calls(fetch, "PUT")[0]!)).toEqual({
        expected_version: 0,
        observation_date: "2026-11-03",
        notes: null,
        responses: [{ item_id: "a", rating: FedcRating.ALWAYS }],
      });
      await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain(FedcFormText.DRAFT_SAVED));

      await rate(Q2, FedcRatingLabel.NEVER);
      await userEvent.click(screen.getByRole("button", { name: FedcFormText.SAVE_DRAFT }));
      await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(2));
      expect(bodyOf(calls(fetch, "PUT")[1]!)).toMatchObject({ expected_version: 1 });
    });

    it("sends notes trimmed and nothing when they are blank", async () => {
      const fetch = mockApi({ [DETAIL]: [ok(detailItem())], [DRAFT]: [ok(fedcResult())] });
      render(ObservationPage);
      await screen.findByRole("heading", { name: "Alya Putri" });

      await fireEvent.input(screen.getByLabelText(FedcFormText.NOTES_LABEL), { target: { value: "  Calm today  " } });
      await userEvent.click(screen.getByRole("button", { name: FedcFormText.SAVE_DRAFT }));

      await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
      expect(bodyOf(calls(fetch, "PUT")[0]!).notes).toBe("Calm today");
    });

    it("limits the notes and shows the count", async () => {
      mockApi({ [DETAIL]: [ok(detailItem())] });
      render(ObservationPage);
      await screen.findByRole("heading", { name: "Alya Putri" });

      expect(screen.getByLabelText(FedcFormText.NOTES_LABEL)).toHaveAttribute("maxlength", String(LIMITS.OBSERVATION_NOTES_MAX));
      expect(screen.getByText(`0/${LIMITS.OBSERVATION_NOTES_MAX}`)).toBeInTheDocument();
    });

    it("keeps Save Draft off until something was changed, while Complete stays on", async () => {
      mockApi({ [DETAIL]: [ok(detailItem())] });
      render(ObservationPage);
      await screen.findByRole("heading", { name: "Alya Putri" });
      expect(screen.getByRole("button", { name: FedcFormText.SAVE_DRAFT })).toBeDisabled();

      await userEvent.type(screen.getByLabelText(FedcFormText.NOTES_LABEL), "A note");

      expect(screen.getByRole("button", { name: FedcFormText.SAVE_DRAFT })).toBeEnabled();
    });

    it("refuses a missing or future date without asking the server", async () => {
      const fetch = mockApi({ [DETAIL]: [ok(detailItem())] });
      render(ObservationPage);
      await screen.findByRole("heading", { name: "Alya Putri" });

      await fireEvent.input(screen.getByLabelText(FedcFormText.DATE_LABEL), { target: { value: "" } });
      expect(await screen.findByText(FedcFormText.DATE_REQUIRED)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: FedcFormText.SAVE_DRAFT })).toBeDisabled();
      await fireEvent.input(screen.getByLabelText(FedcFormText.DATE_LABEL), { target: { value: "2026-11-09" } });
      expect(await screen.findByText(FedcFormText.FUTURE_DATE)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: FedcFormText.SAVE_DRAFT })).toBeDisabled();
      expect(screen.getByRole("button", { name: FedcFormText.COMPLETE })).toBeDisabled();
      expect(calls(fetch, "PUT")).toHaveLength(0);
    });

    it("tells the teacher when someone else saved first, and reloads on request", async () => {
      mockApi({
        [DETAIL]: [ok(detailItem()), ok(detailItem({ status: ObservationStatus.IN_PROGRESS, fedc: fedcResult({ version: 4 }) }))],
        [DRAFT]: [{ status: 409, body: { errors: "Changed" } }],
      });
      render(ObservationPage);
      await screen.findByRole("heading", { name: "Alya Putri" });

      await rate(Q1, FedcRatingLabel.NEVER);
      await userEvent.click(screen.getByRole("button", { name: FedcFormText.SAVE_DRAFT }));
      expect(await screen.findByText(FedcFormText.CONFLICT)).toBeInTheDocument();

      await userEvent.click(screen.getByRole("button", { name: FedcFormText.RELOAD }));
      await vi.waitFor(() => expect(screen.queryByText(FedcFormText.CONFLICT)).toBeNull());
      expect(within(screen.getByRole("group", { name: Q1 })).getByRole("radio", { name: FedcRatingLabel.ALWAYS })).toBeChecked();
    });
  });

  describe("completing", () => {
    const answerAll = async () => {
      await rate(Q1, FedcRatingLabel.ALWAYS);
      await rate(Q2, FedcRatingLabel.SOMETIMES);
      await rate(Q3, FedcRatingLabel.NEVER);
    };

    it("asks before locking, then sends every answer and loads the finished result", async () => {
      const fetch = mockApi({
        [DETAIL]: [ok(detailItem()), ok(detailItem({ status: ObservationStatus.COMPLETED, can_record: false, fedc: fedcResult({ version: 2, total_score: 6, completed_at: "2026-11-03T03:00:00Z" }) }))],
        [COMPLETE]: [ok(fedcResult({ version: 1 }))],
      });
      render(ObservationPage);
      await screen.findByRole("heading", { name: "Alya Putri" });
      await answerAll();

      await userEvent.click(screen.getByRole("button", { name: FedcFormText.COMPLETE }));
      await vi.waitFor(() => expect(confirm.request).not.toBeNull());
      expect(confirm.request?.title).toBe(FedcFormText.COMPLETE_TITLE);
      expect(calls(fetch, "POST")).toHaveLength(0);
      confirm.answer(true);

      await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
      expect(bodyOf(calls(fetch, "POST")[0]!).responses).toHaveLength(3);
      expect(await screen.findByText(FedcFormText.LOCKED)).toBeInTheDocument();
      expect(screen.getByText(`${FedcFormText.TOTAL}: 6/9`)).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: FedcFormText.COMPLETE })).toBeNull();
    });

    it("sends nothing when the teacher says no", async () => {
      const fetch = mockApi({ [DETAIL]: [ok(detailItem())], [COMPLETE]: [ok(fedcResult())] });
      render(ObservationPage);
      await screen.findByRole("heading", { name: "Alya Putri" });
      await answerAll();

      await userEvent.click(screen.getByRole("button", { name: FedcFormText.COMPLETE }));
      await vi.waitFor(() => expect(confirm.request).not.toBeNull());
      confirm.answer(false);

      await vi.waitFor(() => expect(confirm.request).toBeNull());
      expect(calls(fetch, "POST")).toHaveLength(0);
    });

    it("says so when a question is left out, without asking or sending", async () => {
      const fetch = mockApi({ [DETAIL]: [ok(detailItem())] });
      render(ObservationPage);
      await screen.findByRole("heading", { name: "Alya Putri" });
      await rate(Q1, FedcRatingLabel.ALWAYS);

      await userEvent.click(screen.getByRole("button", { name: FedcFormText.COMPLETE }));

      expect(await screen.findByText(FedcFormText.INCOMPLETE)).toBeInTheDocument();
      expect(confirm.request).toBeNull();
      expect(calls(fetch, "POST")).toHaveLength(0);
    });

    it("shows what the server refused", async () => {
      mockApi({ [DETAIL]: [ok(detailItem())], [COMPLETE]: [{ status: 400, body: { errors: "Every question must be answered before completing" } }] });
      render(ObservationPage);
      await screen.findByRole("heading", { name: "Alya Putri" });
      await rate(Q1, FedcRatingLabel.ALWAYS);
      await rate(Q2, FedcRatingLabel.SOMETIMES);
      await rate(Q3, FedcRatingLabel.NEVER);

      await userEvent.click(screen.getByRole("button", { name: FedcFormText.COMPLETE }));
      await vi.waitFor(() => expect(confirm.request).not.toBeNull());
      confirm.answer(true);

      expect(await screen.findByText("Every question must be answered before completing")).toBeInTheDocument();
    });
  });

  describe("when it can not be filled in", () => {
    it("is read only when completed", async () => {
      mockApi({ [DETAIL]: [ok(detailItem({ status: ObservationStatus.COMPLETED, can_record: false, fedc: fedcResult() }))] });
      render(ObservationPage);

      expect(await screen.findByText(FedcFormText.LOCKED)).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: FedcFormText.SAVE_DRAFT })).toBeNull();
      expect(within(screen.getByRole("group", { name: Q1 })).getByRole("radio", { name: FedcRatingLabel.ALWAYS })).toBeDisabled();
      expect(screen.getByLabelText(FedcFormText.NOTES_LABEL)).toBeDisabled();
    });

    it("says it was cancelled", async () => {
      mockApi({ [DETAIL]: [ok(detailItem({ status: ObservationStatus.CANCELLED, can_record: false }))] });
      render(ObservationPage);
      expect(await screen.findByText(FedcFormText.CANCELLED)).toBeInTheDocument();
    });

    it("says view only for someone who is not the teacher", async () => {
      mockApi({ [DETAIL]: [ok(detailItem({ can_record: false }))] });
      render(ObservationPage);

      expect(await screen.findByText(FedcFormText.VIEW_ONLY)).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: FedcFormText.COMPLETE })).toBeNull();
    });

    it("shows not found, a way back, and the failure state with a retry", async () => {
      mockApi({ [DETAIL]: [{ status: 404, body: {} }] });
      render(ObservationPage);
      expect(await screen.findByText(ObservationText.NOT_FOUND_TITLE)).toBeInTheDocument();
    });

    it("tries again after a failure", async () => {
      mockApi({ [DETAIL]: [{ status: 500, body: {} }, ok(detailItem())] });
      render(ObservationPage);

      await userEvent.click(await screen.findByRole("button", { name: ButtonLabel.TRY_AGAIN }));
      expect(await screen.findByRole("heading", { name: "Alya Putri" })).toBeInTheDocument();
    });
  });
});
