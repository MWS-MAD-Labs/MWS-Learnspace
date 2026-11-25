import { cleanup, render, screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { createRawSnippet } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { guardianAcknowledgePath, guardianReportPath, guardianReportsPath, GuardianApiPath } from "#lib/constants/api.ts";
import { GuardianPrintText, GuardianText } from "#lib/constants/copy.ts";
import { GuardianSessionStatus } from "#lib/constants/guardian.ts";
import { GuardianRoute } from "#lib/constants/routes.ts";
import { mockApi, ok } from "./academic-fixtures.ts";

const { goto, pageState } = vi.hoisted(() => ({ goto: vi.fn(), pageState: { params: {} as Record<string, string>, url: new URL("http://app.test/guardian") } }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto }));
vi.mock("$app/state", () => ({ page: pageState }));

const { default: SignInPage } = await import("../routes/guardian/sign-in/+page.svelte");
const { default: ShellHarness } = await import("./harness/GuardianBareHarness.svelte");
const { default: Shell } = await import("#lib/components/guardian/GuardianShell.svelte");
const { default: ListPage } = await import("../routes/guardian/+page.svelte");
const { default: ReportPage } = await import("../routes/guardian/reports/[id]/+page.svelte");
const { default: PrintPage } = await import("../routes/guardian/reports/[id]/print/+page.svelte");
const { default: GuardianLayout } = await import("../routes/guardian/+layout.svelte");
const { guardianSession } = await import("#lib/stores/guardian-session.svelte.ts");
const { guardianRedirect, childOptions, maskEmail, splitReports, initialsOf, childChoices } = await import("#lib/utils/guardian.ts");

const ANA = "11111111-1111-4111-8111-111111111111";
const BUDI = "22222222-2222-4222-8222-222222222222";
const PUB_1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PUB_2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const GUARDIAN_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const GUARDIAN_ID_2 = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

const child = (id: string, name: string, guardian = GUARDIAN_ID) => ({ guardian_id: guardian, student_id: id, student_name: name, relationship: "MOTHER" });
const me = (children = [child(ANA, "Ana")]) => ({ email: "mom@parents.example.com", children });
const item = (id: string, student = { id: ANA, full_name: "Ana" }, acknowledged_at: string | null = null) => ({
  id,
  student,
  report_type: "WEEKLY",
  period_start: "2026-09-14",
  period_end: "2026-09-20",
  published_at: "2026-09-21T03:00:00.000Z",
  acknowledged_at,
});
const goal = { goal_id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee", goal_text: "Greets classmates", status: "ACTIVE", weeks_of_evidence: 3, progress: "Greeted two classmates" };
const notes = { strengths: "Warm", challenges: "Picture cards", home_school_points: ["Practice at home"] };
const detail = (over: Record<string, unknown> = {}) => ({ ...item(PUB_1), is_current: true, report: { student: { id: ANA, full_name: "Ana" }, goals: [goal], ...notes, weeks_expected: null, weeks_written: null }, ...over });

const calls = (fetch: ReturnType<typeof vi.fn>, method: string) => fetch.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === method);
const sent = (fetch: ReturnType<typeof vi.fn>, method: string, index = 0) => JSON.parse(String((calls(fetch, method)[index]![1] as RequestInit).body));

const boxes = () => screen.getAllByRole("textbox", { name: new RegExp(`^${GuardianText.CODE_DIGIT}`) }) as HTMLInputElement[];
const codeValue = () => boxes().map((box) => box.value).join("");
// Types into the boxes of the code, from the first empty one.
const typeCode = async (text: string) => {
  const empty = boxes().find((box) => box.value === "") ?? boxes()[0]!;
  await userEvent.click(empty);
  await userEvent.keyboard(text);
};
const reachCodeStep = async () => {
  await userEvent.type(screen.getByLabelText(GuardianText.EMAIL), "mom@parents.example.com");
  await userEvent.click(screen.getByRole("button", { name: GuardianText.SEND_CODE }));
  await screen.findByRole("group", { name: GuardianText.CODE });
};

beforeEach(() => {
  goto.mockReset();
  pageState.params = {};
  pageState.url = new URL("http://app.test/guardian");
  guardianSession.signedIn(me());
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("guardian sign in", () => {
  it("checks the email before asking for a code, and shows how many characters are left", async () => {
    const fetch = mockApi({});
    render(SignInPage);
    expect(screen.getByText("0/100")).toBeTruthy();

    await userEvent.type(screen.getByLabelText(GuardianText.EMAIL), "not-an-email");
    await userEvent.click(screen.getByRole("button", { name: GuardianText.SEND_CODE }));

    expect(screen.getByText(GuardianText.EMAIL_INVALID)).toBeTruthy();
    expect(calls(fetch, "POST")).toHaveLength(0);
  });

  it("keeps Send Code off until an email is typed", async () => {
    mockApi({});
    render(SignInPage);
    expect(screen.getByRole("button", { name: GuardianText.SEND_CODE })).toBeDisabled();

    await userEvent.type(screen.getByLabelText(GuardianText.EMAIL), "mom@parents.example.com");

    expect(screen.getByRole("button", { name: GuardianText.SEND_CODE })).toBeEnabled();
  });

  it("asks for the code, then signs in with it", async () => {
    const fetch = mockApi({ [GuardianApiPath.CODE]: [ok({ sent: true })], [GuardianApiPath.VERIFY]: [ok(me())] });
    guardianSession.ended();
    render(SignInPage);

    await userEvent.type(screen.getByLabelText(GuardianText.EMAIL), " Mom@Parents.example.com ");
    await userEvent.click(screen.getByRole("button", { name: GuardianText.SEND_CODE }));
    await screen.findByRole("group", { name: GuardianText.CODE });
    expect(sent(fetch, "POST", 0)).toEqual({ email: "Mom@Parents.example.com" });

    await typeCode("12ab34");
    expect(codeValue()).toBe("1234");
    await typeCode("56");
    await userEvent.click(screen.getByRole("button", { name: GuardianText.SIGN_IN }));

    await waitFor(() => expect(guardianSession.status).toBe(GuardianSessionStatus.SIGNED_IN));
    expect(sent(fetch, "POST", 1)).toEqual({ email: "Mom@Parents.example.com", code: "123456" });
  });

  it("says a wrong code is wrong, clears it, and lets the guardian try another email", async () => {
    mockApi({ [GuardianApiPath.CODE]: [ok({ sent: true })], [GuardianApiPath.VERIFY]: [{ status: 401, body: { errors: "x" } }] });
    guardianSession.ended();
    render(SignInPage);
    await userEvent.type(screen.getByLabelText(GuardianText.EMAIL), "mom@parents.example.com");
    await userEvent.click(screen.getByRole("button", { name: GuardianText.SEND_CODE }));
    await screen.findByRole("group", { name: GuardianText.CODE });
    await typeCode("000000");

    await userEvent.click(screen.getByRole("button", { name: GuardianText.SIGN_IN }));

    expect(await screen.findByText(GuardianText.CODE_WRONG)).toBeTruthy();
    expect(codeValue()).toBe("");
    expect(guardianSession.status).toBe(GuardianSessionStatus.SIGNED_OUT);
    await userEvent.click(screen.getByRole("button", { name: GuardianText.USE_OTHER_EMAIL }));
    expect(screen.getByLabelText(GuardianText.EMAIL)).toBeTruthy();
  });

  it("keeps Sign In off until the code has six digits", async () => {
    const fetch = mockApi({ [GuardianApiPath.CODE]: [ok({ sent: true })] });
    render(SignInPage);
    await userEvent.type(screen.getByLabelText(GuardianText.EMAIL), "mom@parents.example.com");
    await userEvent.click(screen.getByRole("button", { name: GuardianText.SEND_CODE }));
    await screen.findByRole("group", { name: GuardianText.CODE });
    await typeCode("123");

    expect(screen.getByRole("button", { name: GuardianText.SIGN_IN })).toBeDisabled();
    expect(calls(fetch, "POST")).toHaveLength(1);
  });
});

describe("the sign-in page without a bar", () => {
  it("has a headline, the name of the portal above it, and no bar and no card", async () => {
    mockApi({});
    guardianSession.ended();
    render(ShellHarness);

    expect(screen.getByRole("heading", { name: GuardianText.SIGN_IN_HEADLINE })).toBeTruthy();
    expect(screen.getByAltText(GuardianText.BRAND)).toBeTruthy();
    expect(screen.queryByText(/Family Portal/)).toBeNull();
    expect(screen.queryByRole("button", { name: GuardianText.SIGN_OUT })).toBeNull();
    expect(screen.queryByRole("banner")).toBeNull();
  });

  it("has no bar for a guardian who is signed in either: the name and Sign Out are plain, the address is at the foot", async () => {
    render(Shell, { email: "mom@parents.example.com", onsignout: () => undefined, children: createRawSnippet(() => ({ render: () => "<p>Reports</p>" })) });

    expect(screen.queryByRole("banner")).toBeNull();
    expect(screen.getByAltText(GuardianText.BRAND)).toBeTruthy();
    expect(screen.getByRole("button", { name: GuardianText.SIGN_OUT })).toBeTruthy();
    expect(screen.getByText("Signed in as mom@parents.example.com")).toBeTruthy();
  });
});

describe("the code boxes and the sign-in page", () => {
  it("welcomes with few words, and says the code works for ten minutes in one small line", async () => {
    mockApi({ [GuardianApiPath.CODE]: [ok({ sent: true })] });
    guardianSession.ended();
    render(SignInPage);

    expect(screen.getByRole("heading", { name: "Welcome" })).toBeTruthy();
    expect(screen.getByText("Enter your email and we will send you a code.")).toBeTruthy();
    await reachCodeStep();
    expect(screen.getByRole("heading", { name: "Check your email" })).toBeTruthy();
    expect(screen.getByText(/^We sent a code to/)).toBeTruthy();
    expect(screen.getByText("The code works for 10 minutes. Not there? Check spam.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Change email" })).toBeTruthy();
  });

  it("shows the address masked, one box for each digit, and names each box", async () => {
    mockApi({ [GuardianApiPath.CODE]: [ok({ sent: true })] });
    guardianSession.ended();
    render(SignInPage);

    await reachCodeStep();

    expect(screen.getByText("m***@parents.example.com")).toBeTruthy();
    expect(screen.queryByText("mom@parents.example.com")).toBeNull();
    expect(boxes()).toHaveLength(6);
    expect(boxes()[1]!.getAttribute("aria-label")).toBe("Code, digit 2 of 6");
    expect(boxes()[0]!.getAttribute("autocomplete")).toBe("one-time-code");
    expect(screen.getByRole("heading", { name: GuardianText.CODE_HEADLINE })).toBeTruthy();
    expect(screen.queryByText(/Step \d of 2/)).toBeNull();
    expect(screen.getByText(GuardianText.CODE_NOTE)).toBeTruthy();
  });

  it("fills the boxes from a pasted code, and goes back with Backspace and the arrows", async () => {
    mockApi({ [GuardianApiPath.CODE]: [ok({ sent: true })] });
    guardianSession.ended();
    render(SignInPage);
    await reachCodeStep();

    await userEvent.click(boxes()[0]!);
    await userEvent.paste("12 34-56");
    expect(codeValue()).toBe("123456");

    await userEvent.click(boxes()[5]!);
    await userEvent.keyboard("{Backspace}");
    expect(codeValue()).toBe("12345");
    await userEvent.keyboard("{Backspace}");
    expect(codeValue()).toBe("1234");
    await userEvent.keyboard("{ArrowLeft}");
    expect(document.activeElement).toBe(boxes()[3]);
  });

  it("counts down before a code can be asked for again, then offers it", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    try {
      const fetch = mockApi({ [GuardianApiPath.CODE]: [ok({ sent: true }), ok({ sent: true })] });
      guardianSession.ended();
      render(SignInPage);
      await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).type(screen.getByLabelText(GuardianText.EMAIL), "mom@parents.example.com");
      await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(screen.getByRole("button", { name: GuardianText.SEND_CODE }));
      await screen.findByRole("group", { name: GuardianText.CODE });

      expect(screen.getByRole("button", { name: "Resend in 60s" })).toBeDisabled();
      await vi.advanceTimersByTimeAsync(15_000);
      expect(screen.getByRole("button", { name: "Resend in 45s" })).toBeDisabled();
      await vi.advanceTimersByTimeAsync(45_000);
      const again = screen.getByRole("button", { name: GuardianText.SEND_AGAIN });
      expect(again).toBeEnabled();

      await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(again);
      await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(2));
      expect(screen.getByRole("button", { name: "Resend in 60s" })).toBeDisabled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("says the portal is closed, with its hours, and offers no form", async () => {
    mockApi({ [GuardianApiPath.PORTAL_STATUS]: [ok({ open: false, message: "The family portal is closed right now. It opens Monday to Saturday, 06:00 to 21:00." })] });
    guardianSession.ended();
    render(SignInPage);

    expect(await screen.findByText(/Monday to Saturday, 06:00 to 21:00/)).toBeTruthy();
    expect(screen.getByText(GuardianText.CLOSED_TITLE)).toBeTruthy();
    expect(screen.queryByLabelText(GuardianText.EMAIL)).toBeNull();
    expect(screen.getByRole("button", { name: GuardianText.TRY_AGAIN })).toBeTruthy();
  });

  it("closes the form when the server refuses the code because of the hours", async () => {
    mockApi({
      [GuardianApiPath.CODE]: [{ status: 403, body: { errors: "closed" } }],
      [GuardianApiPath.PORTAL_STATUS]: [ok({ open: true, message: null }), ok({ open: false, message: "The family portal is closed right now. Please try again later." })],
    });
    guardianSession.ended();
    render(SignInPage);
    await userEvent.type(screen.getByLabelText(GuardianText.EMAIL), "mom@parents.example.com");
    await userEvent.click(screen.getByRole("button", { name: GuardianText.SEND_CODE }));

    expect(await screen.findByText(/Please try again later/)).toBeTruthy();
    expect(screen.queryByLabelText(GuardianText.EMAIL)).toBeNull();
  });
});

describe("guardian reports list", () => {
  it("lists the reports with new and read marks, each linking to its page", async () => {
    mockApi({ [GuardianApiPath.REPORTS]: [ok({ items: [item(PUB_1), item(PUB_2, { id: ANA, full_name: "Ana" }, "2026-09-22T01:00:00.000Z")] })] });
    render(ListPage);

    const links = await screen.findAllByRole("link");

    expect(links.map((link) => link.getAttribute("href"))).toEqual([`/guardian/reports/${PUB_1}`, `/guardian/reports/${PUB_2}`]);
    expect(screen.getByRole("heading", { name: GuardianText.SECTION_NEW })).toBeTruthy();
    expect(screen.getByRole("heading", { name: GuardianText.SECTION_EARLIER })).toBeTruthy();
    expect(screen.getByText(GuardianText.READ)).toBeTruthy();
    expect(screen.getAllByText("Weekly Report")).toHaveLength(2);
    expect(screen.getAllByText("14 Sept to 20 Sept 2026")).toHaveLength(2);
    expect(screen.getAllByText(/^Shared 21 Sept/)).toHaveLength(2);
  });

  it("shows a child filter only for a guardian of more than one child, and asks for that child", async () => {
    guardianSession.signedIn(me([child(ANA, "Ana"), child(BUDI, "Budi", GUARDIAN_ID_2)]));
    const fetch = mockApi({ [GuardianApiPath.REPORTS]: [ok({ items: [item(PUB_1)] })], [guardianReportsPath(BUDI)]: [ok({ items: [] })] });
    render(ListPage);
    await screen.findAllByRole("link");

    await userEvent.click(await screen.findByRole("radio", { name: "Budi" }));

    await waitFor(() => expect(fetch.mock.calls.some(([url]) => String(url).endsWith(guardianReportsPath(BUDI)))).toBe(true));
    expect(await screen.findByText(GuardianText.NO_REPORTS_TITLE)).toBeTruthy();
  });

  it("names a single child on a card, and lets the guardian of two choose a child or all of them", async () => {
    mockApi({ [GuardianApiPath.REPORTS]: [ok({ items: [item(PUB_1)] })] });
    render(ListPage);
    await screen.findAllByRole("link");
    expect(screen.getByText("Ana")).toBeTruthy();
    expect(screen.queryByRole("radio")).toBeNull();
    cleanup();

    guardianSession.signedIn(me([child(ANA, "Ana"), child(BUDI, "Budi", GUARDIAN_ID_2)]));
    const fetch = mockApi({ [GuardianApiPath.REPORTS]: [ok({ items: [item(PUB_1)] }), ok({ items: [item(PUB_1)] })], [guardianReportsPath(BUDI)]: [ok({ items: [] })] });
    render(ListPage);
    await screen.findAllByRole("link");
    expect(screen.getByRole("radio", { name: GuardianText.ALL_CHILDREN })).toHaveAttribute("aria-checked", "true");

    await userEvent.click(screen.getByRole("radio", { name: "Budi" }));
    await waitFor(() => expect(fetch.mock.calls.some(([url]) => String(url).endsWith(guardianReportsPath(BUDI)))).toBe(true));
    expect(screen.getByRole("radio", { name: "Budi" })).toHaveAttribute("aria-checked", "true");
    await userEvent.click(screen.getByRole("radio", { name: GuardianText.ALL_CHILDREN }));
    await waitFor(() => expect(screen.getByRole("radio", { name: GuardianText.ALL_CHILDREN })).toHaveAttribute("aria-checked", "true"));
  });

  it("puts what has not been read under New and the rest under Earlier, and leaves out an empty section", async () => {
    mockApi({ [GuardianApiPath.REPORTS]: [ok({ items: [item(PUB_2, { id: ANA, full_name: "Ana" }, "2026-09-22T01:00:00.000Z")] })] });
    render(ListPage);

    await screen.findAllByRole("link");

    expect(screen.queryByRole("heading", { name: GuardianText.SECTION_NEW })).toBeNull();
    expect(screen.getByRole("heading", { name: GuardianText.SECTION_EARLIER })).toBeTruthy();
  });

  it("shows no filter for one child, and an empty state without reports", async () => {
    mockApi({ [GuardianApiPath.REPORTS]: [ok({ items: [] })] });
    render(ListPage);

    expect(await screen.findByText(GuardianText.NO_REPORTS_TITLE)).toBeTruthy();
    expect(screen.queryByText(GuardianText.CHILD)).toBeNull();
  });

  it("keeps the session and says the portal is closed when the server refuses because of the hours", async () => {
    mockApi({ [GuardianApiPath.REPORTS]: [{ status: 403, body: { errors: "closed" } }], [GuardianApiPath.PORTAL_STATUS]: [ok({ open: false, message: "The family portal is closed right now. It opens every day, 06:00 to 21:00." })] });
    render(ListPage);

    await waitFor(() => expect(guardianSession.status).toBe(GuardianSessionStatus.CLOSED));
    await waitFor(() => expect(guardianSession.closedMessage).toContain("06:00 to 21:00"));
    expect(guardianSession.me).not.toBeNull();
  });

  it("sends the guardian to sign in when the session has ended", async () => {
    mockApi({ [GuardianApiPath.REPORTS]: [{ status: 401, body: { errors: "Unauthorized" } }] });
    render(ListPage);

    await waitFor(() => expect(guardianSession.status).toBe(GuardianSessionStatus.SIGNED_OUT));
  });
});

describe("guardian report page", () => {
  beforeEach(() => {
    pageState.params = { id: PUB_1 };
  });

  it("keeps the way back to the left, not stretched across the page", async () => {
    mockApi({ [guardianReportPath(PUB_1)]: [ok(detail())] });
    const { container } = render(ReportPage);
    await screen.findByText("Greets classmates");

    const back = screen.getByRole("link", { name: GuardianText.BACK });
    expect(back.parentElement?.className).toContain("back");
    expect(container.querySelector(".page > a")).toBeNull();
  });

  it("offers to save the report as a PDF, which opens the sheet for print", async () => {
    mockApi({ [guardianReportPath(PUB_1)]: [ok(detail())] });
    render(ReportPage);
    await screen.findByText("Greets classmates");

    await userEvent.click(screen.getByRole("button", { name: GuardianPrintText.SAVE_PDF }));

    expect(goto).toHaveBeenCalledWith(`/guardian/reports/${PUB_1}/print`);
  });

  it("shows the first point of a goal as its title and the other points as bullets", async () => {
    mockApi({ [guardianReportPath(PUB_1)]: [ok(detail({ report: { student: { id: ANA, full_name: "Ana" }, goals: [{ ...goal, goal_text: "Greets classmates\nWaits for a turn" }], ...notes, weeks_expected: null, weeks_written: null } }))] });
    render(ReportPage);

    expect(await screen.findByRole("heading", { name: "Greets classmates" })).toBeTruthy();
    expect(screen.getByText("Waits for a turn")).toBeTruthy();
  });

  it("shows the goals in words, and nothing the school keeps to itself", async () => {
    mockApi({ [guardianReportPath(PUB_1)]: [ok(detail())] });
    render(ReportPage);

    expect(await screen.findByText("Greets classmates")).toBeTruthy();
    expect(screen.getByText("Greeted two classmates")).toBeTruthy();
    expect(screen.getByText("Based on 3 weeks of notes")).toBeTruthy();
    expect(screen.getByText(GuardianText.GOAL_ACTIVE)).toBeTruthy();
    expect(screen.getByRole("link", { name: GuardianText.BACK }).getAttribute("href")).toBe(GuardianRoute.HOME);
  });

  it("shows the narrative first and the three points beside it, and leaves out a point the school left empty", async () => {
    mockApi({ [guardianReportPath(PUB_1)]: [ok(detail({ report: { student: { id: ANA, full_name: "Ana" }, goals: [goal], ...notes, challenges: "  ", weeks_expected: null, weeks_written: null } }))] });
    render(ReportPage);

    expect(await screen.findByText(GuardianText.PROGRESS)).toBeTruthy();
    expect(screen.getByText(GuardianText.STRENGTHS)).toBeTruthy();
    expect(screen.getByText(GuardianText.HOME_SCHOOL)).toBeTruthy();
    expect(screen.queryByText(GuardianText.SUPPORT_NEEDS)).toBeNull();
  });

  it("shows the strengths, what helps and the points for the home once for the whole report, not under each goal", async () => {
    const second = { ...goal, goal_id: "ffffffff-ffff-4fff-8fff-ffffffffffff", goal_text: "Shares a toy" };
    mockApi({ [guardianReportPath(PUB_1)]: [ok(detail({ report: { student: { id: ANA, full_name: "Ana" }, goals: [goal, second], ...notes, home_school_points: ["Practice at home", "Read together"], weeks_expected: null, weeks_written: null } }))] });
    render(ReportPage);

    await screen.findByText("Shares a toy");
    expect(screen.getAllByText(GuardianText.STRENGTHS)).toHaveLength(1);
    expect(screen.getAllByText(GuardianText.HOME_SCHOOL)).toHaveLength(1);
    expect(screen.getByText("Practice at home")).toBeTruthy();
    expect(screen.getByText("Read together")).toBeTruthy();
  });

  it("opens with the name of the child, the kind of report and its period as chips, and when it was shared", async () => {
    mockApi({ [guardianReportPath(PUB_1)]: [ok(detail())] });
    render(ReportPage);

    expect(await screen.findByRole("heading", { name: "Ana" })).toBeTruthy();
    expect(screen.getByText("Weekly Report")).toBeTruthy();
    expect(screen.getByText("14 Sept to 20 Sept 2026")).toBeTruthy();
    expect(screen.getByText("Shared 21 Sept")).toBeTruthy();
  });

  it("says how many weeks of notes it is based on when it was made before all were written, and nothing otherwise", async () => {
    mockApi({ [guardianReportPath(PUB_1)]: [ok(detail({ report: { student: { id: ANA, full_name: "Ana" }, goals: [goal], ...notes, weeks_expected: 4, weeks_written: 3 } }))] });
    render(ReportPage);
    expect(await screen.findByText("Based on 3 of 4 weeks of notes")).toBeTruthy();
    cleanup();

    mockApi({ [guardianReportPath(PUB_1)]: [ok(detail({ report: { student: { id: ANA, full_name: "Ana" }, goals: [goal], ...notes, weeks_expected: 4, weeks_written: 4 } }))] });
    render(ReportPage);
    await screen.findByText("Greets classmates");
    expect(screen.queryByText(/of 4 weeks of notes/)).toBeNull();
  });

  it("marks the report as read once, and then says when", async () => {
    const fetch = mockApi({
      [guardianReportPath(PUB_1)]: [ok(detail())],
      [guardianAcknowledgePath(PUB_1)]: [ok(detail({ acknowledged_at: "2026-09-22T03:00:00.000Z" }))],
    });
    render(ReportPage);

    await userEvent.click(await screen.findByRole("button", { name: GuardianText.MARK_AS_READ }));

    expect(await screen.findByText(new RegExp(GuardianText.READ_ON))).toBeTruthy();
    expect(screen.queryByRole("button", { name: GuardianText.MARK_AS_READ })).toBeNull();
    expect(calls(fetch, "POST")).toHaveLength(1);
  });

  it("keeps a replaced report readable but offers no way to mark it", async () => {
    mockApi({ [guardianReportPath(PUB_1)]: [ok(detail({ is_current: false }))] });
    render(ReportPage);

    expect(await screen.findByText(GuardianText.REPLACED)).toBeTruthy();
    expect(screen.queryByRole("button", { name: GuardianText.MARK_AS_READ })).toBeNull();
  });

  it("shows a not found page for a report that is not theirs", async () => {
    mockApi({ [guardianReportPath(PUB_1)]: [{ status: 404, body: { errors: "Report not found" } }] });
    render(ReportPage);

    expect(await screen.findByText(GuardianText.NOT_FOUND_TITLE)).toBeTruthy();
  });
});

describe("guardian layout", () => {
  const body = createRawSnippet(() => ({ render: () => "<p>inside</p>" }));
  const mount = () => {
    mockApi({ [GuardianApiPath.ME]: [ok(me())] });
    return render(GuardianLayout, { children: body });
  };

  it("shows the portal with the guardian's email and a way out, once the session is known", async () => {
    mount();

    expect(await screen.findByText("inside")).toBeTruthy();
    expect(screen.getByText("Signed in as mom@parents.example.com")).toBeTruthy();
    expect(screen.getByRole("button", { name: GuardianText.SIGN_OUT })).toBeTruthy();
  });

  it("signs out, and sends the guardian to the sign in page", async () => {
    const fetch = mockApi({ [GuardianApiPath.ME]: [ok(me())], [GuardianApiPath.LOGOUT]: [ok({ signed_out: true })] });
    render(GuardianLayout, { children: body });

    await userEvent.click(await screen.findByRole("button", { name: GuardianText.SIGN_OUT }));

    await waitFor(() => expect(goto).toHaveBeenCalledWith(GuardianRoute.SIGN_IN, { replaceState: true }));
    expect(calls(fetch, "POST")).toHaveLength(1);
  });
});

describe("where a guardian belongs", () => {
  it("sends a signed out guardian to sign in, and a signed in one away from it", () => {
    expect(guardianRedirect(GuardianSessionStatus.SIGNED_OUT, GuardianRoute.HOME)).toBe(GuardianRoute.SIGN_IN);
    expect(guardianRedirect(GuardianSessionStatus.SIGNED_OUT, `${GuardianRoute.HOME}/reports/x`)).toBe(GuardianRoute.SIGN_IN);
    expect(guardianRedirect(GuardianSessionStatus.SIGNED_OUT, GuardianRoute.SIGN_IN)).toBeNull();
    expect(guardianRedirect(GuardianSessionStatus.SIGNED_IN, GuardianRoute.SIGN_IN)).toBe(GuardianRoute.HOME);
    expect(guardianRedirect(GuardianSessionStatus.SIGNED_IN, GuardianRoute.HOME)).toBeNull();
    expect(guardianRedirect(GuardianSessionStatus.LOADING, GuardianRoute.HOME)).toBeNull();
  });

  it("offers a choice of children only when there is more than one, each once", () => {
    expect(childOptions([child(ANA, "Ana")])).toEqual([]);
    expect(childOptions([child(ANA, "Ana"), child(ANA, "Ana", GUARDIAN_ID_2)])).toEqual([]);
    expect(childOptions([child(ANA, "Ana"), child(BUDI, "Budi", GUARDIAN_ID_2)]).map((option) => option.label)).toEqual([GuardianText.ALL_CHILDREN, "Ana", "Budi"]);
  });
});

describe("splitReports and the names of the children", () => {
  it("splits the reports by whether they were read, each side in its order", () => {
    const split = splitReports([{ id: 1, acknowledged_at: null }, { id: 2, acknowledged_at: "x" }, { id: 3, acknowledged_at: null }]);
    expect(split.fresh.map((row) => row.id)).toEqual([1, 3]);
    expect(split.earlier.map((row) => row.id)).toEqual([2]);
  });

  it("takes the first letters of the first two words as initials, and lists each child once", () => {
    expect(initialsOf("Indra Santoso")).toBe("IS");
    expect(initialsOf("  ana ")).toBe("A");
    expect(initialsOf("Budi Dwi Santoso")).toBe("BD");
    expect(childChoices([child(ANA, "Ana"), child(ANA, "Ana", GUARDIAN_ID_2), child(BUDI, "Budi")])).toEqual([{ id: ANA, name: "Ana" }, { id: BUDI, name: "Budi" }]);
  });
});

describe("maskEmail", () => {
  it("keeps the first letter and the domain, and shows nothing of the rest", () => {
    expect(maskEmail("mom@parents.example.com")).toBe("m***@parents.example.com");
    expect(maskEmail("  A@b.co ")).toBe("A***@b.co");
    expect(maskEmail("not-an-email")).toBe("not-an-email");
  });
});

describe("/guardian/reports/[id]/print", () => {
  beforeEach(() => {
    pageState.params = { id: PUB_1 };
  });

  it("lays out what the guardian reads as a sheet, with the student, the period, each goal with how it went, and the notes, and nothing of the staff", async () => {
    mockApi({ [guardianReportPath(PUB_1)]: [ok(detail())] });
    render(PrintPage);

    expect(await screen.findByRole("heading", { level: 1, name: "WEEKLY REPORT" })).toBeTruthy();
    expect(screen.getByText("Ana")).toBeTruthy();
    expect(screen.getByText("Greets classmates")).toBeTruthy();
    expect(screen.getByText("Greeted two classmates")).toBeTruthy();
    expect(screen.getByText("Warm")).toBeTruthy();
    expect(screen.getByText("Practice at home")).toBeTruthy();
    expect(screen.queryByText(/score|strategy|review comment/i)).toBeNull();
    expect(screen.getByRole("button", { name: GuardianPrintText.PRINT })).toBeTruthy();
    expect(screen.getByRole("button", { name: GuardianPrintText.BACK })).toBeTruthy();
  });

  it("says the report is not found for one that is not the guardian's", async () => {
    mockApi({ [guardianReportPath(PUB_1)]: [{ status: 404, body: { errors: "x" } }] });
    render(PrintPage);

    expect(await screen.findByText(GuardianText.NOT_FOUND_TITLE)).toBeTruthy();
  });
});
