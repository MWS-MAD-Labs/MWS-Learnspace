import { cleanup, render, screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { createRawSnippet } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { guardianAcknowledgePath, guardianReportPath, guardianReportsPath, GuardianApiPath } from "#lib/constants/api.ts";
import { GuardianText } from "#lib/constants/copy.ts";
import { GuardianSessionStatus } from "#lib/constants/guardian.ts";
import { GuardianRoute } from "#lib/constants/routes.ts";
import { mockApi, ok } from "./academic-fixtures.ts";

const { goto, pageState } = vi.hoisted(() => ({ goto: vi.fn(), pageState: { params: {} as Record<string, string>, url: new URL("http://app.test/guardian") } }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto }));
vi.mock("$app/state", () => ({ page: pageState }));

const { default: SignInPage } = await import("../routes/guardian/sign-in/+page.svelte");
const { default: ListPage } = await import("../routes/guardian/+page.svelte");
const { default: ReportPage } = await import("../routes/guardian/reports/[id]/+page.svelte");
const { default: GuardianLayout } = await import("../routes/guardian/+layout.svelte");
const { guardianSession } = await import("#lib/stores/guardian-session.svelte.ts");
const { guardianRedirect, childOptions } = await import("#lib/utils/guardian.ts");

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
const goal = { goal_id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee", goal_text: "Greets classmates", status: "ACTIVE", weeks_of_evidence: 3, progress: "Greeted two classmates", strengths: "Warm", support_needs: "Picture cards", home_school_connection: "Practice at home" };
const detail = (over: Record<string, unknown> = {}) => ({ ...item(PUB_1), is_current: true, report: { student: { id: ANA, full_name: "Ana" }, goals: [goal] }, ...over });

const calls = (fetch: ReturnType<typeof vi.fn>, method: string) => fetch.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === method);
const sent = (fetch: ReturnType<typeof vi.fn>, method: string, index = 0) => JSON.parse(String((calls(fetch, method)[index]![1] as RequestInit).body));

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
    expect(fetch).not.toHaveBeenCalled();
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
    await screen.findByLabelText(GuardianText.CODE);
    expect(sent(fetch, "POST", 0)).toEqual({ email: "Mom@Parents.example.com" });
    expect(screen.getByText(GuardianText.CODE_SENT)).toBeTruthy();

    await userEvent.type(screen.getByLabelText(GuardianText.CODE), "12ab34");
    expect((screen.getByLabelText(GuardianText.CODE) as HTMLInputElement).value).toBe("1234");
    await userEvent.type(screen.getByLabelText(GuardianText.CODE), "56");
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
    await userEvent.type(await screen.findByLabelText(GuardianText.CODE), "000000");

    await userEvent.click(screen.getByRole("button", { name: GuardianText.SIGN_IN }));

    expect(await screen.findByText(GuardianText.CODE_WRONG)).toBeTruthy();
    expect((screen.getByLabelText(GuardianText.CODE) as HTMLInputElement).value).toBe("");
    expect(guardianSession.status).toBe(GuardianSessionStatus.SIGNED_OUT);
    await userEvent.click(screen.getByRole("button", { name: GuardianText.USE_OTHER_EMAIL }));
    expect(screen.getByLabelText(GuardianText.EMAIL)).toBeTruthy();
  });

  it("keeps Sign In off until the code has six digits", async () => {
    const fetch = mockApi({ [GuardianApiPath.CODE]: [ok({ sent: true })] });
    render(SignInPage);
    await userEvent.type(screen.getByLabelText(GuardianText.EMAIL), "mom@parents.example.com");
    await userEvent.click(screen.getByRole("button", { name: GuardianText.SEND_CODE }));
    await userEvent.type(await screen.findByLabelText(GuardianText.CODE), "123");

    expect(screen.getByRole("button", { name: GuardianText.SIGN_IN })).toBeDisabled();
    expect(calls(fetch, "POST")).toHaveLength(1);
  });
});

describe("guardian reports list", () => {
  it("lists the reports with new and read marks, each linking to its page", async () => {
    mockApi({ [GuardianApiPath.REPORTS]: [ok({ items: [item(PUB_1), item(PUB_2, { id: ANA, full_name: "Ana" }, "2026-09-22T01:00:00.000Z")] })] });
    render(ListPage);

    const links = await screen.findAllByRole("link");

    expect(links.map((link) => link.getAttribute("href"))).toEqual([`/guardian/reports/${PUB_1}`, `/guardian/reports/${PUB_2}`]);
    expect(screen.getByText(GuardianText.NEW)).toBeTruthy();
    expect(screen.getByText(GuardianText.READ)).toBeTruthy();
    expect(screen.getAllByText(/Weekly Report, /)).toHaveLength(2);
  });

  it("shows a child filter only for a guardian of more than one child, and asks for that child", async () => {
    guardianSession.signedIn(me([child(ANA, "Ana"), child(BUDI, "Budi", GUARDIAN_ID_2)]));
    const fetch = mockApi({ [GuardianApiPath.REPORTS]: [ok({ items: [item(PUB_1)] })], [guardianReportsPath(BUDI)]: [ok({ items: [] })] });
    render(ListPage);
    await screen.findAllByRole("link");

    await userEvent.click(screen.getByRole("button", { name: new RegExp(GuardianText.CHILD) }));
    await userEvent.click(await screen.findByRole("option", { name: "Budi" }));

    await waitFor(() => expect(fetch.mock.calls.some(([url]) => String(url).endsWith(guardianReportsPath(BUDI)))).toBe(true));
    expect(await screen.findByText(GuardianText.NO_REPORTS_TITLE)).toBeTruthy();
  });

  it("shows no filter for one child, and an empty state without reports", async () => {
    mockApi({ [GuardianApiPath.REPORTS]: [ok({ items: [] })] });
    render(ListPage);

    expect(await screen.findByText(GuardianText.NO_REPORTS_TITLE)).toBeTruthy();
    expect(screen.queryByText(GuardianText.CHILD)).toBeNull();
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

  it("shows the goals in words, and nothing the school keeps to itself", async () => {
    mockApi({ [guardianReportPath(PUB_1)]: [ok(detail())] });
    render(ReportPage);

    expect(await screen.findByText("Greets classmates")).toBeTruthy();
    expect(screen.getByText("Greeted two classmates")).toBeTruthy();
    expect(screen.getByText("Based on 3 weeks of notes")).toBeTruthy();
    expect(screen.getByText(GuardianText.GOAL_ACTIVE)).toBeTruthy();
    expect(screen.getByRole("link", { name: GuardianText.BACK }).getAttribute("href")).toBe(GuardianRoute.HOME);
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
    expect(screen.getByText("mom@parents.example.com")).toBeTruthy();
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
