import { render, screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiPath, gradeSubjectsPath, subjectMergePath, unitReviewChainPath } from "#lib/constants/api.ts";
import { ClassText } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { session } from "#lib/stores/session.svelte.ts";
import { validMe } from "./auth-fixtures.ts";
import { mockApi, ok } from "./academic-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));

const { default: Page } = await import("../routes/(app)/report-subjects/+page.svelte");

const GRADE = "9a000000-0000-4000-8000-000000000001";
const MATH = "5a000000-0000-4000-8000-000000000001";
const ART = "5a000000-0000-4000-8000-000000000002";
const UNIT = "1a000000-0000-4000-8000-000000000001";
const setup = (chosen: { id: string; name: string; scale: string }[] = []) => ({
  subjects: [{ id: ART, name: "Art" }, { id: MATH, name: "Mathematics" }],
  units: [{ id: UNIT, name: "Elementary", stages: ["COORDINATOR"] }],
  grades: [{ id: GRADE, name: "Grade 1", unit: { id: UNIT, name: "Elementary" }, subjects: chosen }],
});
const putBody = (fetchMock: ReturnType<typeof mockApi>) => {
  const call = (fetchMock.mock.calls as unknown as [unknown, RequestInit | undefined][]).find(([, init]) => init?.method === "PUT")!;
  return JSON.parse(String(call[1]!.body));
};

describe("the report subjects page", () => {
  beforeEach(() => {
    session.user = { ...validMe(), permissions: [Permission.USE, Permission.REPORT_READ, Permission.REPORT_MANAGE] };
  });
  afterEach(() => vi.unstubAllGlobals());

  it("lists every subject with the ones of the grade ticked and their scale, and no bar to save until something changes", async () => {
    mockApi({ [ApiPath.GRADES]: [ok(setup([{ id: MATH, name: "Mathematics", scale: "EXPLORING" }]))] });
    render(Page);

    expect(await screen.findByRole("checkbox", { name: "In Report: Mathematics" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "In Report: Art" })).not.toBeChecked();
    expect(screen.getByRole("button", { name: /Exploring Scale/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
  });

  it("saves the subjects ticked with their scale from the bar that appears once something changed", async () => {
    const fetchMock = mockApi({ [ApiPath.GRADES]: [ok(setup())], [gradeSubjectsPath(GRADE)]: [ok({})] });
    render(Page);
    await userEvent.click(await screen.findByRole("checkbox", { name: "In Report: Art" }));

    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(putBody(fetchMock)).toEqual({ subjects: [{ subject_id: ART, scale: "BEGINNER" }] });
  });

  it("shows only the subjects Central lists for the grade, with no tick to add or take one away, and lets the scale be chosen", async () => {
    const fromCentral = { ...setup([{ id: MATH, name: "Mathematics", scale: "EXPLORING" }]), grades: [{ ...setup().grades[0], from_central: true, subjects: [{ id: MATH, name: "Mathematics", scale: "EXPLORING" }] }] };
    mockApi({ [ApiPath.GRADES]: [ok(fromCentral)] });
    render(Page);

    expect(await screen.findByText(/set in Central/)).toBeInTheDocument();
    expect(screen.getByText("Mathematics")).toBeInTheDocument();
    expect(screen.queryByText("Art")).toBeNull();
    expect(screen.queryByRole("checkbox", { name: /In Report/ })).toBeNull();
    expect(screen.getByRole("button", { name: /Exploring Scale/ })).toBeInTheDocument();
  });

  it("merges a subject into another one after saying which goes into which, and reloads the subjects", async () => {
    const fetchMock = mockApi({ [ApiPath.GRADES]: [ok(setup()), ok({ subjects: [{ id: MATH, name: "Mathematics" }], grades: setup().grades })], [subjectMergePath(ART)]: [ok({})] });
    render(Page);
    await userEvent.click(await screen.findByRole("button", { name: "Merge Subject: Art" }));
    expect(screen.getByRole("button", { name: "Merge" })).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: /Merge Into/ }));
    await userEvent.click(await screen.findByRole("option", { name: "Mathematics" }));

    expect(screen.getByText(/Art will be merged into Mathematics/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Merge" }));
    const post = (fetchMock.mock.calls as unknown as [unknown, RequestInit | undefined][]).find(([, init]) => init?.method === "POST")!;
    expect(JSON.parse(String(post[1]!.body))).toEqual({ into_id: MATH });
    // Reloaded with one subject left, which has nothing to be merged into.
    await waitFor(() => expect(screen.queryByRole("checkbox", { name: "In Report: Art" })).toBeNull());
    expect(screen.queryByRole("button", { name: /Merge Subject:/ })).toBeNull();
  });

  it("shows nothing to someone who may not manage the reports", async () => {
    session.user = { ...validMe(), permissions: [Permission.USE, Permission.REPORT_READ] };
    const fetchMock = mockApi({ [ApiPath.GRADES]: [ok(setup())] });
    render(Page);

    expect(await screen.findByText(ClassText.FORBIDDEN_TITLE)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sets the review chain of the unit: the coordinator stays, the order is fixed, and it saves only after a change", async () => {
    const fetchMock = mockApi({ [ApiPath.GRADES]: [ok(setup())], [unitReviewChainPath(UNIT)]: [ok({})] });
    render(Page);
    expect(await screen.findByRole("checkbox", { name: "1. Coordinator" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Save Chain" })).toBeDisabled();

    await userEvent.click(screen.getByRole("checkbox", { name: "3. Principal" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "2. Vice Principal" }));
    await userEvent.click(screen.getByRole("button", { name: "Save Chain" }));

    await waitFor(() => expect(putBody(fetchMock)).toEqual({ stages: ["COORDINATOR", "VICE_PRINCIPAL", "PRINCIPAL"] }));
  });
});
