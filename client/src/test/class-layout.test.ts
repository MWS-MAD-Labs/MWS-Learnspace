import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { createRawSnippet } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiPath } from "#lib/constants/api.ts";
import { ButtonLabel, ClassTabLabel, ClassText } from "#lib/constants/copy.ts";
import { Route, classAttendanceRoute, classRoute } from "#lib/constants/routes.ts";
import { CLASS_ID, OTHER_CLASS_ID, mockApi, ok, validClass } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));
vi.mock("$app/state", () => ({
  page: { params: { id: "7c1e0000-0000-4000-8000-000000000001" }, url: new URL("http://app.test/classes/7c1e0000-0000-4000-8000-000000000001/attendance") },
}));

const { default: ClassLayout } = await import("../routes/(app)/classes/[id]/+layout.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const children = createRawSnippet(() => ({ render: () => "<p>Tab content</p>" }));

describe("/classes/[id] layout", () => {
  afterEach(() => {
    session.user = null;
    vi.unstubAllGlobals();
  });

  it("hides the Attendance tab from someone who only reads", async () => {
    session.user = validMe({ permissions: ["learnspace.use", "learnspace.attendance.read"] });
    mockApi({ [ApiPath.CLASSES]: [ok([validClass()])] });
    render(ClassLayout, { children });

    await screen.findByRole("heading", { level: 1, name: "Grade 1 Alpha" });
    expect(screen.queryByRole("link", { name: ClassTabLabel.ATTENDANCE })).toBeNull();
    expect(screen.getByRole("link", { name: ClassTabLabel.STUDENTS })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: ClassTabLabel.OVERVIEW })).toBeInTheDocument();
  });

  it("shows the class header, the tabs with the current one marked, and the tab", async () => {
    session.user = validMe({ permissions: ["learnspace.use", "learnspace.attendance.record"] });
    mockApi({ [ApiPath.CLASSES]: [ok([validClass()])] });
    render(ClassLayout, { children });

    expect(await screen.findByRole("heading", { level: 1, name: "Grade 1 Alpha" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: ClassText.BACK })).toHaveAttribute("href", Route.CLASSES);
    expect(screen.getByRole("link", { name: ClassTabLabel.STUDENTS })).toHaveAttribute("href", classRoute(CLASS_ID));
    expect(screen.getByRole("link", { name: ClassTabLabel.ATTENDANCE })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: ClassTabLabel.ATTENDANCE })).toHaveAttribute("href", classAttendanceRoute(CLASS_ID));
    expect(screen.getByText("Tab content")).toBeInTheDocument();
  });

  it("shows not found without tabs when the class is not in the list", async () => {
    mockApi({ [ApiPath.CLASSES]: [ok([validClass({ id: OTHER_CLASS_ID })])] });
    render(ClassLayout, { children });

    expect(await screen.findByText(ClassText.NOT_FOUND_MESSAGE)).toBeInTheDocument();
    expect(screen.queryByText("Tab content")).toBeNull();
  });

  it("tries again after a failure", async () => {
    mockApi({ [ApiPath.CLASSES]: [{ status: 503 }, ok([validClass()])] });
    render(ClassLayout, { children });

    await userEvent.click(await screen.findByRole("button", { name: ButtonLabel.TRY_AGAIN }));
    expect(await screen.findByText("Tab content")).toBeInTheDocument();
  });
});
