import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { ClassNarrativeErrorMessage } from "../constants/class-narrative";
import { ClassReportKind, TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { ClassNarrativeResponse } from "../model/class-narrative-model";
import { Permission } from "../permissions";
import { ClassNarrativeService } from "../service/class-narrative-service";
import { ClassSyncService } from "../service/class-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { centralId } from "./academic-fixtures";
import { centralAssignment, centralClass, deleteAllTestData, findTestClasses, memberFor, syncTestYear, testSubject } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { seedReportPhotos } from "./narrative-seed";
import { centralStudent, findTestStudents } from "./student-fixtures";
import { createPersonTracker, setReviewPhases, type TestPerson } from "./test-utils";

// A student no group names, in any subject, still gets the words of their own religion and grade.
const people = createPersonTracker();
const homeroom = people.create("rest-homeroom");
const editor = people.create("rest-editor");
const head = people.create("rest-head");
const WRITER = [Permission.REPORT_READ, Permission.REPORT_WRITE];
const HEAD = [Permission.REPORT_READ, Permission.REPORT_APPROVE, Permission.STUDENTS_READ_ALL, Permission.SCOPE_ORGANIZATION];
const EDITOR = [Permission.REPORT_READ, Permission.REPORT_MANAGE, Permission.STUDENTS_READ_ALL, Permission.SCOPE_ORGANIZATION];

async function call<T>(method: "GET" | "POST" | "PUT", url: string, person: TestPerson, permissions: Permission[], body?: unknown) {
  FakeCentral.grant(person.sub, { permissions: [Permission.USE, ...permissions] });
  const cookie = await hubCookie(person);
  const res = await web.request(url, method === "GET" ? { headers: { cookie } } : { method, headers: { cookie, "content-type": "application/json" }, body: JSON.stringify(body ?? {}) });
  return { status: res.status, body: (await res.json()) as { data?: T; errors?: string } };
}

const texts = (word: string) => Object.fromEntries(["accomplishments", "areas_of_growth", "classroom_support", "parental_support", "closing"].map((part) => [part, `${word} for {nick_name}.`]));
const rest = (word: string) => [{ level: 2, is_rest: true, student_ids: [], texts: texts(word) }];

let semester = "";
const classes = new Map<string, string>();
const students = new Map<string, string>();
const base = (label: string) => `/api/classes/${classes.get(label)}/mid-semester-reports/${semester}`;
const narrative = async (label: string) => (await call<ClassNarrativeResponse>("GET", `${base(label)}/narrative`, editor, EDITOR)).body.data!;
const preview = async (label: string, student: string) => {
  const row = await prismaClient.classNarrative.findFirstOrThrow({ where: { class_id: classes.get(label)!, kind: ClassReportKind.MID_SEMESTER }, select: { id: true } });
  return ClassNarrativeService.previewStudent(row.id, students.get(student)!, "Semester 1", "");
};

const roster = () => [
  centralStudent("ana", { current_class_id: centralId("1a"), full_name: "Ana", religion_code: "ISLAM" }),
  centralStudent("budi", { current_class_id: centralId("1a"), full_name: "Budi", religion_code: "HINDU" }),
  centralStudent("cici", { current_class_id: centralId("mixed"), full_name: "Cici" }),
  centralStudent("dodi", { current_class_id: centralId("mixed"), full_name: "Dodi", current_grade_id: centralId("grade-2"), current_grade: "Grade 2" }),
];

beforeAll(async () => {
  await deleteAllTestData();
  await syncTestYear();
  FakeCentral.classes([centralClass("1a"), centralClass("mixed", { additional_grade_ids: [centralId("grade-2")], additional_grade_names: ["Grade 2"] })]);
  const member = memberFor(homeroom.email, "rest-homeroom", homeroom.sub);
  const placed = (name: string, religion = false) => ({ subject: testSubject(name), subject_id: centralId(`rest-${name}`), subject_name: testSubject(name), subject_pillar: "INTELLECT", subject_is_religion: religion, workforce_member: member });
  FakeCentral.assignments([
    centralAssignment("1a", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: member }),
    centralAssignment("1a", placed("Religion", true)),
    centralAssignment("mixed", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: member }),
    centralAssignment("mixed", placed("Math")),
  ]);
  await ClassSyncService.syncClasses();
  for (const row of await findTestClasses()) classes.set(row.name.replace("Class ", ""), row.id);
  FakeCentral.students(roster());
  await StudentSyncService.syncStudents();
  for (const row of await findTestStudents()) students.set(row.full_name, row.id);
  semester = (await prismaClient.semester.findFirstOrThrow({ where: { central_id: { endsWith: "-s1" } }, orderBy: { created_at: "desc" } })).id;
  for (const label of classes.keys()) for (const [person, permissions] of [[homeroom, WRITER], [editor, EDITOR], [head, HEAD]] as const) await call("GET", base(label), person, permissions);
  await setReviewPhases(classes.get("1a")!, "MID_SEMESTER", [editor], [head]);
});

afterAll(async () => {
  FakeCentral.resetClasses();
  await deleteAllTestData();
  await people.cleanup();
});

describe("students only the group of the rest reaches", () => {
  it("have the focus and the texts of their religion, and a religion with nothing written holds Approve", async () => {
    const subject = (await prismaClient.subject.findFirstOrThrow({ where: { name: testSubject("Religion") } })).id;
    for (const code of ["ISLAM", "HINDU"]) {
      const { version } = (await narrative("1a")).subjects.find((row) => row.subject_id === subject)!;
      const saved = await call("PUT", `${base("1a")}/narrative/subjects/${subject}`, homeroom, WRITER, { expected_version: version, religion_code: code, focus: `Focus ${code}`, groups: rest(code) });
      expect([saved.status, saved.body.errors]).toEqual([200, undefined]);
      // Done and Reopen of one religion, as the page sends them.
      for (const step of ["done", "reopen", "done"]) expect((await call("POST", `${base("1a")}/narrative/subjects/${subject}/${step}?religion_code=${code}`, homeroom, WRITER)).status).toBe(200);
    }
    const shown = await preview("1a", "Budi");
    expect(shown.focus.get(subject)).toBe("Focus HINDU");
    expect(shown.perSubject.get(subject)?.closing).toBe("HINDU for budi.");

    await seedReportPhotos(classes.get("1a")!, "MID_SEMESTER");
    expect((await call("POST", `${base("1a")}/narrative/photos/done`, homeroom, WRITER)).status).toBe(200);

    // Putu joins the class while the narrative waits, and nothing is written for their religion.
    expect((await narrative("1a")).religion_gaps).toEqual([]);
    FakeCentral.students([...roster(), centralStudent("putu", { current_class_id: centralId("1a"), full_name: "Putu", religion_code: "BUDDHIST" })]);
    await StudentSyncService.syncStudents();
    students.set("Putu", (await findTestStudents()).find((row) => row.full_name === "Putu")!.id);
    const held = await narrative("1a");
    expect(held.religion_gaps).toEqual([{ student_id: students.get("Putu")!, student_name: "Putu", section: testSubject("Religion"), religion: "Buddhist" }]);
    const refused = await call("POST", `${base("1a")}/narrative/decision`, editor, EDITOR, { command: "APPROVE", expected_version: held.version });
    expect([refused.status, refused.body.errors]).toEqual([409, ClassNarrativeErrorMessage.RELIGION_MISSING]);

    // Sent back, only the new religion is written; the others stay done, and it goes to the reviewer again.
    const target = { scope: "SUBJECT", subject_id: subject };
    expect((await call("POST", `${base("1a")}/narrative/decision`, editor, EDITOR, { command: "REQUEST_REVISION", comment: "Write for Putu.", expected_version: held.version, targets: [target] })).status).toBe(200);
    const review = (await call<{ id: string }[]>("GET", `${base("1a")}/narrative/reviews`, homeroom, WRITER)).body.data![0]!;
    expect((await call("POST", `${base("1a")}/narrative/revision-items/${review.id}/0`, homeroom, WRITER, { status: "RESOLVED" })).status).toBe(200);
    const open = (await narrative("1a")).subjects.find((row) => row.subject_id === subject)!;
    expect(open.religions.map((row) => [row.code, row.done]).sort()).toEqual([["BUDDHIST", false], ["HINDU", true], ["ISLAM", true]]);
    // A new student needs their photos too before it can go.
    await prismaClient.classReportPhoto.deleteMany({ where: { student_report: { report: { class_id: classes.get("1a")! } } } });
    await seedReportPhotos(classes.get("1a")!, "MID_SEMESTER");
    expect((await call("PUT", `${base("1a")}/narrative/subjects/${subject}`, homeroom, WRITER, { expected_version: open.version, religion_code: "BUDDHIST", focus: "Focus BUDDHIST", groups: rest("BUDDHIST") })).status).toBe(200);
    expect((await call("POST", `${base("1a")}/narrative/subjects/${subject}/done?religion_code=BUDDHIST`, homeroom, WRITER)).status).toBe(200);
    const again = await narrative("1a");
    expect([again.status, again.religion_gaps]).toEqual(["EDITOR_REVIEW", []]);

    expect((await call("POST", `${base("1a")}/narrative/decision`, editor, EDITOR, { command: "APPROVE", expected_version: again.version })).status).toBe(200);
    expect((await call("POST", `${base("1a")}/narrative/decision`, head, HEAD, { command: "APPROVE", expected_version: again.version + 1 })).status).toBe(200);
    for (const [name, code] of [["Ana", "ISLAM"], ["Budi", "HINDU"], ["Putu", "BUDDHIST"]] as const) {
      const row = await prismaClient.studentReportSubject.findFirstOrThrow({ where: { subject_id: subject, student_report: { student_id: students.get(name)! } }, select: { focus: true, texts: true } });
      expect(row.focus).toBe(`Focus ${code}`);
      expect((row.texts as Record<string, string>).accomplishments).toBe(`${code} for ${name.toLowerCase()}.`);
    }
  });

  it("have the words of their own grade in a class of more than one grade", async () => {
    const subject = (await prismaClient.subject.findFirstOrThrow({ where: { name: testSubject("Math") } })).id;
    for (const name of ["Cici", "Dodi"]) {
      const grade = (await prismaClient.student.findUniqueOrThrow({ where: { id: students.get(name)! }, select: { grade_id: true } })).grade_id!;
      const { version } = (await call<ClassNarrativeResponse>("GET", `${base("mixed")}/narrative?grade_id=${grade}`, editor, EDITOR)).body.data!.subjects.find((row) => row.subject_id === subject)!;
      const saved = await call("PUT", `${base("mixed")}/narrative/subjects/${subject}?grade_id=${grade}`, homeroom, WRITER, { expected_version: version, focus: `Focus ${name}`, groups: rest(name) });
      expect([saved.status, saved.body.errors]).toEqual([200, undefined]);
    }
    for (const name of ["Cici", "Dodi"]) {
      const shown = await preview("mixed", name);
      expect(shown.focus.get(subject)).toBe(`Focus ${name}`);
      expect(shown.perSubject.get(subject)?.closing).toBe(`${name} for ${name.toLowerCase()}.`);
    }
  });
});
