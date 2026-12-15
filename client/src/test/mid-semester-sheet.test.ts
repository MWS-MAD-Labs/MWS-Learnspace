import { render, screen, within } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import MidSemesterSheet from "#lib/components/class-report/MidSemesterSheet.svelte";
import { ClassReportStatus, PeriodKind } from "#lib/constants/class-report.ts";
import { midSheet, SHEET_GALLERY, SHEET_MATH } from "./mid-sheet-fixtures.ts";

const photoPath = (photo: { id: string }) => `/photo/${photo.id}`;

// Every part the PDF draws is in the page: the cover, the philosophy, the life photo, the health, the activity and its gallery, and the MTSS.
describe("the Mid Semester sheet in the page", () => {
  it("has the parts of the PDF with their data", () => {
    render(MidSemesterSheet, { sheet: midSheet(), forFamily: true, photoPath });

    const cover = screen.getByRole("region", { name: "Student Profile" });
    expect(within(cover).getByText("Budi Lestari")).toBeInTheDocument();
    expect(within(cover).getByText("12 March 2014")).toBeInTheDocument();
    expect(within(cover).getByText(/Mid Semester 1 \| Grade 1 Alpha/)).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Our Philosophy" })).toHaveTextContent("INTELLECT");
    expect(screen.getByRole("region", { name: "Life @ Millennia WS" })).toBeInTheDocument();

    const health = screen.getByRole("region", { name: "Health" });
    expect(health).toHaveTextContent("Wears glasses.");
    expect(health).toHaveTextContent("120 cm");
    expect(within(health).getByRole("row", { name: /Polio/ })).toBeInTheDocument();

    const activity = screen.getByRole("region", { name: "Intellect: Mathematics" });
    expect(activity).toHaveTextContent("Circles.");
    expect(activity).toHaveTextContent("Drew a circle.");
    expect(screen.getByAltText(/Mathematics: circle.webp/)).toHaveAttribute("src", `/photo/${SHEET_GALLERY}`);
    expect(SHEET_MATH).toBeTruthy();

    expect(screen.getByRole("region", { name: "Summary of Baseline & Support Plan" })).toHaveTextContent("Fluency");
    expect(screen.getByRole("region", { name: "MTSS Plan for this period" })).toHaveTextContent("Paired reading");
    expect(screen.getByRole("region", { name: "MTSS Plan for this period" })).toHaveTextContent("20 December 2026");
  });

  it("marks a report that is not approved a draft for the staff only, and names the Semester one", () => {
    const draft = midSheet({ status: ClassReportStatus.DRAFT, semester: { id: "s", name: "S", position: 1, kind: PeriodKind.SEMESTER } });
    const { unmount } = render(MidSemesterSheet, { sheet: draft, photoPath });
    expect(screen.getByText(/Semester 1 \| Grade 1 Alpha \| Draft/)).toBeInTheDocument();
    unmount();
    render(MidSemesterSheet, { sheet: draft, forFamily: true, photoPath });
    expect(screen.queryByText(/Draft/)).toBeNull();
  });

  it("has a page for each event of Excellence, then the Gallery of the student in it", () => {
    const events = [{ id: "e1000000-0000-4000-8000-000000000001", title: "Independence Day", text: "Ana raised the flag.", photos: [{ id: "f1000000-0000-4000-8000-000000000009", name: "flag.jpg" }], can_write: false }];
    render(MidSemesterSheet, { sheet: midSheet({ events }), forFamily: true, photoPath });
    expect(screen.getByRole("region", { name: "Excellence: Independence Day" })).toBeInTheDocument();
    expect(screen.getByText("Ana raised the flag.")).toBeInTheDocument();
    const gallery = screen.getByRole("region", { name: "Gallery: Independence Day" });
    expect(within(gallery).getByRole("img", { name: "Independence Day: flag.jpg" })).toBeInTheDocument();
  });

  it("says so when there is no photo", () => {
    render(MidSemesterSheet, { sheet: midSheet({ formal_photo: null, main_photo: null, pillars: [] }), forFamily: true, photoPath });
    expect(screen.queryByRole("region", { name: "Life @ Millennia WS" })).toBeNull();
    expect(screen.getAllByText("AL").length).toBeGreaterThan(0);
  });
});
