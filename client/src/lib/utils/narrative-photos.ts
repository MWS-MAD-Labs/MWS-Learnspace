import { ClassNarrativeText } from "#lib/constants/class-narrative.ts";
import type { ReportOverview } from "#lib/validation/class-report.ts";
import type { MidOverview } from "#lib/validation/mid-report.ts";

// The photos of one student the Photos section needs and how many of them are there: a highlight for a monthly report; the formal and the signature for a
// Mid Semester or Semester one (its activity and event photos are in the card of each).
export type PhotoStudent = { id: string; name: string; have: number; need: number };

export function photoStudentsOf(overview: ReportOverview | MidOverview | null): PhotoStudent[] {
  if (!overview) return [];
  return overview.students.map((row) => {
    if (typeof row.photos === "number") return { id: row.id, name: row.full_name, have: Math.min(row.photos, 1), need: 1 };
    return { id: row.id, name: row.full_name, have: Number(row.photos.formal) + Number(row.photos.signature), need: 2 };
  });
}

// The photos of each student in one gallery of a Mid Semester or Semester report (an activity by its subject, or an event): an event needs one, an
// activity none.
export function galleryStudentsOf(overview: ReportOverview | MidOverview | null, targetId: string, need: number): PhotoStudent[] {
  if (!overview) return [];
  return overview.students.map((row) => ({ id: row.id, name: row.full_name, have: typeof row.photos === "number" ? 0 : (row.photos.gallery[targetId] ?? 0), need }));
}

// How a student is listed in a gallery that needs nothing: by how many photos they have.
export const galleryStudentOptions = (rows: readonly PhotoStudent[]) =>
  rows.map((row) => ({ value: row.id, label: row.need > 0 ? `${row.name} · ${Math.min(row.have, row.need)}/${row.need}` : `${row.name} · ${row.have} ${row.have === 1 ? ClassNarrativeText.GALLERY_PHOTO : ClassNarrativeText.GALLERY_PHOTOS}` }));

// Next to the title of a gallery that needs a photo: how many students have one.
export const galleryProgress = (rows: readonly PhotoStudent[]) =>
  rows.length > 0 && rows[0]!.need > 0 ? `${rows.filter((row) => row.have >= row.need).length} ${ClassNarrativeText.PHOTOS_OF} ${rows.length} ${ClassNarrativeText.EVENT_PHOTOS_HAVE}` : null;

export const photosComplete = (rows: readonly PhotoStudent[]) => rows.length > 0 && rows.every((row) => row.have >= row.need);

// The student asked for, else the first still missing a photo, else the first.
export const pickPhotoStudent = (rows: readonly PhotoStudent[], wanted: string | null) =>
  rows.find((row) => row.id === wanted)?.id ?? rows.find((row) => row.have < row.need)?.id ?? rows[0]?.id ?? "";

export const photoStudentOptions = (rows: readonly PhotoStudent[]) => rows.map((row) => ({ value: row.id, label: `${row.name} · ${row.have}/${row.need}` }));

export function photoStudentNeighbours(rows: readonly PhotoStudent[], id: string) {
  const at = rows.findIndex((row) => row.id === id);
  return { previous: at > 0 ? rows[at - 1]!.id : null, next: at >= 0 && at < rows.length - 1 ? rows[at + 1]!.id : null };
}

// The photos a document of a student holds, as one key: it changes when one is added or taken away.
export const photoKeyOf = (groups: readonly (readonly { id: string }[] | null | undefined)[]) => groups.map((group) => (group ?? []).map((photo) => photo.id).join(",")).join("|");

// The same key for the document of a Mid Semester or Semester student: the formal and signature photo, every gallery and every event.
export const midPhotoKeyOf = (student: { formal_photo: { id: string } | null; main_photo: { id: string } | null; pillars: readonly { activities: readonly { photos: readonly { id: string }[] }[] }[]; events: readonly { photos: readonly { id: string }[] }[] }) =>
  photoKeyOf([student.formal_photo ? [student.formal_photo] : [], student.main_photo ? [student.main_photo] : [], ...student.pillars.flatMap((group) => group.activities.map((activity) => activity.photos)), ...student.events.map((event) => event.photos)]);
