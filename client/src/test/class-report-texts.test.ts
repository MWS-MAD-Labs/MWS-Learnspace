import { cleanup, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { classReportTextPath, classReportTextsPath } from "#lib/constants/api.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { Route } from "#lib/constants/routes.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { suggestedLevel } from "#lib/utils/class-report.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";

const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto, afterNavigate: () => undefined }));

const { default: Insert } = await import("#lib/components/class-report/ReportLevelTextInsert.svelte");
const { default: TextsPage } = await import("../routes/(app)/class-report-texts/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const item = (level: number, text: string, version = 1) => ({ level, text, version });
const LIST = classReportTextsPath();
const WRITER = [Permission.USE, Permission.REPORT_READ, Permission.REPORT_WRITE];
const calls = (fetch: ReturnType<typeof vi.fn>, method: string) => fetch.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === method);
const card = (level: number) => within(screen.getByRole("heading", { name: new RegExp(`^Level ${level}:`) }).closest("form")!);

afterEach(() => {
  toast.clear();
  cleanup();
  goto.mockReset();
  session.user = null;
  vi.restoreAllMocks();
});

describe("the level a student was marked at", () => {
  it("is the rounded mean of the levels, and none when nothing is marked", () => {
    expect(suggestedLevel({})).toBeNull();
    expect(suggestedLevel({ a: 3, b: 2 })).toBe(3);
    expect(suggestedLevel({ a: 1, b: 1, c: 2 })).toBe(1);
  });
});

describe("the page of the texts of the levels", () => {
  it("shows a card for each level with the saved text, saves a changed one with its version, and clears one", async () => {
    session.user = { ...validMe(), permissions: WRITER };
    const fetchMock = mockApi({ [LIST]: [ok({ items: [item(2, "Is growing.", 3)] })], [classReportTextPath(2)]: [ok(item(2, "Is growing well.", 4))] });
    render(TextsPage);
    const second = await screen.findByLabelText("Text", { selector: "#level-text-input-2" });
    expect(second).toHaveValue("Is growing.");
    expect(card(1).getByRole("button", { name: "Clear" })).toBeDisabled();
    expect(card(2).getByRole("button", { name: "Save" })).toBeDisabled();

    await userEvent.clear(second);
    await userEvent.type(second, "Is growing well.");
    await userEvent.click(card(2).getByRole("button", { name: "Save" }));

    const put = calls(fetchMock, "PUT")[0]!;
    expect(String(put[0])).toContain(classReportTextPath(2));
    expect(JSON.parse(String((put[1] as RequestInit).body))).toEqual({ text: "Is growing well.", expected_version: 3 });
  });

  it("limits what is typed as the server does, and shows nothing to someone who does not write the reports", async () => {
    session.user = { ...validMe(), permissions: WRITER };
    mockApi({ [LIST]: [ok({ items: [] })] });
    render(TextsPage);
    expect(await screen.findByLabelText("Text", { selector: "#level-text-input-1" })).toHaveAttribute("maxlength", String(LIMITS.REPORT_LEVEL_TEXT_MAX));
    cleanup();

    session.user = { ...validMe(), permissions: [Permission.USE, Permission.REPORT_READ] };
    render(TextsPage);

    expect(screen.queryByRole("heading", { name: "My Level Texts" })).toBeNull();
    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(Route.HOME, { replaceState: true }));
  });
});

describe("putting the text of a level into what is written of a student", () => {
  it("offers the levels with their words, picks the level the student was marked at, and hands the text over", async () => {
    mockApi({ [LIST]: [ok({ items: [item(1, "Is starting."), item(3, "Reached the goal.")] })] });
    const oninsert = vi.fn();
    render(Insert, { suggested: 3, oninsert });

    await userEvent.click(screen.getByRole("button", { name: "Insert From My Texts" }));

    expect(await screen.findByText("Reached the goal.")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /Level 3.*Suggested/ })).toBeChecked();
    expect(screen.getByRole("radio", { name: /Level 2/ })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Insert" }));
    expect(oninsert).toHaveBeenCalledWith("Reached the goal.");
  });
});
