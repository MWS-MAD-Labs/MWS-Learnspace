import { render, screen } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import PhotosTodoCard from "#lib/components/class-report/PhotosTodoCard.svelte";
import { monthlyPhotosTodo, periodPhotosTodo, photosLeft } from "#lib/utils/photos-todo.ts";

const ANA = "a0000000-0000-4000-8000-000000000001";
const BUDI = "a0000000-0000-4000-8000-000000000002";
const DANCE = "d0000000-0000-4000-8000-000000000001";
const MATH = "d0000000-0000-4000-8000-000000000002";
const person = (id: string, name: string) => ({ id, full_name: name, nick_name: name });

describe("the photos still to add in a monthly report", () => {
  const overview = (can_add_photos: boolean) => ({ can_add_photos, students: [{ ...person(ANA, "Ana"), photos: 2 }, { ...person(BUDI, "Budi"), photos: 0 }] }) as never;

  it("asks the homeroom teacher for the students with no photo, and nobody else", () => {
    const [row] = monthlyPhotosTodo(overview(true));
    expect([row!.have, row!.total, row!.missing.map((student) => student.name)]).toEqual([1, 2, ["Budi"]]);
    expect(monthlyPhotosTodo(overview(false))).toEqual([]);
  });
});

describe("the photos still to add in a Mid Semester or Semester report", () => {
  const overview = (can_add_photos: boolean) =>
    ({
      can_add_photos,
      activities: [{ id: DANCE, name: "Dance", pillar: "ARTISTIC_ABILITY" }, { id: MATH, name: "Math", pillar: "INTELLECT" }],
      events: [{ id: "event-1", title: "Book Week" }],
      students: [
        { ...person(ANA, "Ana"), photos: { formal: true, signature: false, gallery: { [DANCE]: 1, "event-1": 2 } } },
        { ...person(BUDI, "Budi"), photos: { formal: false, signature: false, gallery: {} } },
      ],
    }) as never;

  it("asks the homeroom teacher for the formal and the signature photo and the Gallery of each event, and a teacher for the Gallery of their own activity only", () => {
    const home = periodPhotosTodo(overview(true), new Set());
    expect(home.map((row) => [row.label, row.missing.length])).toEqual([["Formal Photo", 1], ["Signature Photo", 2], ["Book Week Gallery", 1]]);
    const teacher = periodPhotosTodo(overview(false), new Set([DANCE]));
    expect(teacher.map((row) => [row.label, row.missing.map((student) => student.name)])).toEqual([["Dance Gallery", ["Budi"]]]);
    expect(periodPhotosTodo(overview(false), new Set())).toEqual([]);
    expect(photosLeft(home)).toBe(4);
  });
});

describe("the card of photos", () => {
  it("says how many students have each kind and how many are to add, or that all are done", () => {
    const rows = [{ key: "a", label: "Formal Photo", have: 1, total: 2, missing: [{ id: BUDI, name: "Budi" }] }];
    render(PhotosTodoCard, { rows, idPrefix: "t" });
    expect(screen.getByText("1 of 2 students")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /1 to add/ })).toBeInTheDocument();
  });

  it("says every student has their photos when none is missing", () => {
    render(PhotosTodoCard, { rows: [{ key: "a", label: "Formal Photo", have: 2, total: 2, missing: [] }], idPrefix: "t" });
    expect(screen.getAllByText("Every student has their photos.").length).toBeGreaterThan(0);
  });
});
