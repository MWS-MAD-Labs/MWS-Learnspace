import { render, screen } from "@testing-library/svelte";
import { createRawSnippet } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ReportSubjectsText } from "#lib/constants/class-report.ts";
import { ClassText } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { REPORT_LEVELS_ROUTE, REPORT_REVIEW_PHASES_ROUTE, Route } from "#lib/constants/routes.ts";
import { reportSetupTabs } from "#lib/utils/report-subjects.ts";
import { validMe } from "./auth-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
const pageState = vi.hoisted(() => ({ url: new URL("http://localhost/report-subjects/review-phases") }));
vi.mock("$app/state", () => ({ page: pageState }));

const { default: SetupLayout } = await import("../routes/(app)/report-subjects/+layout.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const children = createRawSnippet(() => ({ render: () => "<p>The part</p>" }));
const MANAGER = [Permission.USE, Permission.REPORT_READ, Permission.REPORT_MANAGE];

afterEach(() => {
  session.user = null;
});

describe("the parts of the report setup", () => {
  it("are for whoever manages the reports only: the Subjects of each grade, then the Review Phases and the Levels of each unit", () => {
    expect(reportSetupTabs(MANAGER).map((tab) => tab.label)).toEqual([ReportSubjectsText.TAB_SUBJECTS, ReportSubjectsText.TAB_REVIEW_PHASES, ReportSubjectsText.TAB_LEVELS]);
    expect(reportSetupTabs(MANAGER).map((tab) => tab.href)).toEqual([Route.REPORT_SUBJECTS, REPORT_REVIEW_PHASES_ROUTE, REPORT_LEVELS_ROUTE]);
    expect(reportSetupTabs([Permission.USE, Permission.REPORT_READ, Permission.REPORT_APPROVE])).toEqual([]);
  });

  it("show the tabs and the part to a manager, with the current tab marked", () => {
    session.user = validMe({ permissions: MANAGER });
    render(SetupLayout, { children });

    expect(screen.getByRole("heading", { name: "Report Setup" })).toBeInTheDocument();
    expect(screen.getByText("The part")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: ReportSubjectsText.TAB_REVIEW_PHASES })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: ReportSubjectsText.TAB_SUBJECTS })).not.toHaveAttribute("aria-current");
  });

  it("show a refusal and no part to someone who may not manage the reports", () => {
    session.user = validMe({ permissions: [Permission.USE, Permission.REPORT_READ] });
    render(SetupLayout, { children });

    expect(screen.queryByText("The part")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: ReportSubjectsText.TAB_SUBJECTS })).not.toBeInTheDocument();
    expect(screen.getByText(ClassText.FORBIDDEN_TITLE)).toBeInTheDocument();
  });
});
