import { describe, expect, it } from "bun:test";
import { DEV_ACTORS, UnitKey, actorByPerson } from "../dev-stack/actors";
import { Scenario } from "../dev-stack/constants";
import { runScenario } from "../dev-stack/scenarios";
import { DevWorld, PILLARS, buildYear } from "../dev-stack/world";
import { Permission, permissions } from "../permissions";
import { centralAssignmentSchema, centralClassSchema } from "../validation/central-class-validation";
import { centralGuardianSchema, guardianEmail } from "../validation/central-guardian-validation";
import { centralAcademicYearsSchema } from "../validation/central-academic-validation";
import { centralSpecialEducationSchema, centralStudentSchema } from "../validation/central-student-validation";
import { centralSupportSchema } from "../validation/central-support-validation";

const TODAY = "2026-11-04";
const world = () => new DevWorld(() => TODAY);

describe("the academic year of the dev stack", () => {
  it.each([
    ["2026-11-04", "2026/2027"],
    ["2026-07-01", "2026/2027"],
    ["2026-06-30", "2025/2026"],
    ["2027-01-15", "2026/2027"],
    ["2027-06-30", "2026/2027"],
    ["2027-07-01", "2027/2028"],
  ])("holds %s in %s", (today, name) => {
    const year = buildYear(today);

    expect(year.academic_year).toBe(name);
    expect(year.start_date <= today && today <= year.end_date).toBe(true);
    expect(year.start_date.slice(5)).toBe("07-01");
  });

  it("has two semesters inside the year, each with a middle date inside it", () => {
    const year = buildYear(TODAY);

    expect(year.semesters.map((semester) => semester.position)).toEqual([1, 2]);
    for (const semester of year.semesters) {
      expect(semester.start_date >= year.start_date && semester.end_date <= year.end_date).toBe(true);
      expect(semester.half_end_date >= semester.start_date && semester.half_end_date < semester.end_date).toBe(true);
    }
    expect(year.semesters[0]!.end_date < year.semesters[1]!.start_date).toBe(true);
  });
});

describe("what the fake Central holds", () => {
  it("is exactly what the Learnspace sync accepts", () => {
    const data = world();

    expect(centralAcademicYearsSchema.safeParse({ data: data.years() }).success).toBe(true);
    for (const row of data.classes()) expect(centralClassSchema.safeParse(row).success).toBe(true);
    for (const row of data.assignments()) expect(centralAssignmentSchema.safeParse(row).success).toBe(true);
    for (const row of data.students()) expect(centralStudentSchema.safeParse(row).success).toBe(true);
    for (const row of data.specialEducation()) expect(centralSpecialEducationSchema.safeParse(row).success).toBe(true);
    for (const row of data.supports()) expect(centralSupportSchema.safeParse(row).success).toBe(true);
    for (const row of data.guardians()) {
      expect(centralGuardianSchema.safeParse(row).success).toBe(true);
      expect(guardianEmail(row.email)).toBe(row.email);
    }
  });

  it("gives guardians a parent of two children and a student with no guardian at all", () => {
    const data = world();
    const guardians = data.guardians();
    const students = data.data.students;
    const byEmail = new Map<string, Set<string>>();
    for (const guardian of guardians) byEmail.set(guardian.email, (byEmail.get(guardian.email) ?? new Set()).add(guardian.student_id));

    expect([...byEmail.values()].some((set) => set.size === 2)).toBe(true);
    expect(students.some((student) => !guardians.some((guardian) => guardian.student_id === student.id))).toBe(true);
    expect(new Set(guardians.map((guardian) => guardian.id)).size).toBe(guardians.length);
  });

  it("gives each grade the subjects the school teaches there, each under a pillar, with one id safe in a link", () => {
    const data = world().data;
    const of = (grade: string) => data.gradeSubjects.filter((row) => row.grade_name === grade).map((row) => row.subject_name);

    expect(of("Kindergarten A")).toContain("Numeracy");
    expect(of("Kindergarten A")).not.toContain("Math");
    expect(of("Grade 1")).toEqual(of("Grade 2"));
    expect(of("Grade 3")).toContain("History Quest");
    expect(of("Grade 6")).toContain("Japanese");
    expect(of("Grade 7")).toContain("Band");
    expect(of("Grade 7")).not.toContain("Research");
    expect(of("Grade 8")).toContain("Song Composition");
    expect(of("Grade 9")).toEqual(expect.arrayContaining(["Science Investigation", "Research", "Theatre", "Excellence"]));
    expect(new Set(data.gradeSubjects.map((row) => row.grade_name)).size).toBe(10);
    expect(data.gradeSubjects.every((row) => row.subject_pillar !== null && /^subject-[a-z0-9-]+$/.test(row.subject_id))).toBe(true);
    // One name, one id, in every grade.
    const ids = new Map<string, string>();
    for (const row of data.gradeSubjects) expect(ids.set(row.subject_name, ids.get(row.subject_name) ?? row.subject_id).get(row.subject_name)).toBe(row.subject_id);
    expect(new Set(ids.values()).size).toBe(ids.size);
    for (const name of ids.keys()) expect(new Set(data.gradeSubjects.filter((row) => row.subject_name === name).map((row) => row.subject_homeroom_held)).size).toBe(1);
    expect(PILLARS["Theatre"]).toBe("PASSION");
    expect(PILLARS["Religion"]).toBe("SPIRITUAL_WELL_BEING");
    // Held by Homeroom is the same for a subject in every grade: what no subject teacher teaches.
    const held = (grade: string, name: string) => data.gradeSubjects.find((row) => row.grade_name === grade && row.subject_name === name)!.subject_homeroom_held;
    expect([held("Grade 1", "Math"), held("Grade 1", "Bahasa Indonesia"), held("Grade 1", "Music"), held("Kindergarten A", "Literacy"), held("Grade 7", "Math"), held("Grade 9", "Math")]).toEqual([false, false, true, false, false, false]);
  });

  it("lists the religion of every student apart from the students, several in a class, one Other with its name", () => {
    const data = world();
    const rows = data.religions();
    expect(rows.map((row) => row.student_id)).toEqual(data.data.students.map((student) => student.id));
    expect(JSON.stringify(data.data.students)).not.toContain("religion");
    const alpha = new Set(data.data.students.filter((student) => student.current_class_id === "dev-class-g1-alpha").map((student) => student.id));
    expect(new Set(rows.filter((row) => alpha.has(row.student_id)).map((row) => row.religion)).size).toBeGreaterThan(2);
    expect(rows.filter((row) => row.religion === "OTHER").every((row) => row.religion_other === "Kejawen")).toBe(true);
    expect(rows.filter((row) => row.religion !== "OTHER").every((row) => row.religion_other === null)).toBe(true);
  });

  it("has the data docs/uat.md asks for", () => {
    const data = world().data;
    const inClass = (key: string) => data.students.filter((student) => student.current_class_id === `dev-class-${key}`);

    expect(new Set(data.classes.map((klass) => klass.unit_id)).size).toBe(3);
    // A class in every grade, Grade 1 twice.
    expect(data.classes).toHaveLength(11);
    // More than one page of ten, so paging shows.
    expect(inClass("g1-alpha")).toHaveLength(12);
    expect(data.students.filter((student) => student.current_class_id === null)).toHaveLength(1);
    expect(data.students).toHaveLength(61);
    expect(data.classes.every((klass) => data.assignments.some((row) => row.class_id === klass.class_id && row.role === "HOMEROOM"))).toBe(true);
    const alphaRoles = data.assignments.filter((row) => row.class_id === "dev-class-g1-alpha").map((row) => row.role);
    expect(alphaRoles).toEqual(expect.arrayContaining(["HOMEROOM", "SUPPORTING_HOMEROOM", "SUBJECT_TEACHER"]));
  });

  it("gives two special education teachers their own students, and leaves one student without support", () => {
    const stack = world();
    const data = stack.data;
    const bySupporter = (email: string) => data.supports.filter((support) => support.workforce_member.email === email).map((support) => support.student_id);

    expect(bySupporter("guru-se@dev.local")).toHaveLength(3);
    expect(bySupporter("guru-se-dua@dev.local")).toHaveLength(1);
    expect(new Set(data.supports.map((support) => support.student_id)).size).toBe(data.supports.length);
    const alpha = data.students.filter((student) => student.current_class_id === "dev-class-g1-alpha");
    const supported = new Set(data.supports.map((support) => support.student_id));
    expect(alpha.filter((student) => !supported.has(student.id)).length).toBeGreaterThan(0);
    expect(stack.specialEducation().some((student) => student.id === "dev-student-12" && !supported.has(student.id))).toBe(true);
  });

  it("gives every student, class and person an id of their own", () => {
    const data = world().data;

    expect(new Set(data.students.map((student) => student.id)).size).toBe(data.students.length);
    expect(new Set(data.students.map((student) => student.person_id)).size).toBe(data.students.length);
    expect(new Set(data.classes.map((klass) => klass.class_id)).size).toBe(data.classes.length);
    expect(new Set(data.students.map((student) => student.nis)).size).toBe(data.students.length);
  });

  it("only names teachers who are actors, with their own email and person id", () => {
    const data = world().data;

    for (const row of [...data.assignments, ...data.supports]) {
      const actor = actorByPerson(row.workforce_member.person_id);
      expect(actor).toBeDefined();
      expect(row.workforce_member.email).toBe(actor!.email);
    }
  });
});

describe("the actors", () => {
  it("have their own letter, id, email and person id", () => {
    for (const key of ["code", "id", "email", "personId"] as const) expect(new Set(DEV_ACTORS.map((actor) => actor[key])).size).toBe(DEV_ACTORS.length);
  });

  it("cover every letter of the UAT, A to L", () => {
    expect(["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L"].every((code) => DEV_ACTORS.some((actor) => actor.code === code))).toBe(true);
  });

  it("hold only permissions the manifest knows, always with learnspace.use", () => {
    for (const actor of DEV_ACTORS) {
      expect(actor.permissions).toContain(Permission.USE);
      expect(actor.permissions.every((key) => permissions.has(key))).toBe(true);
      expect(new Set(actor.permissions).size).toBe(actor.permissions.length);
    }
  });

  it("make the Super Admin hold every permission, and the person with no access hold none from Central", () => {
    const k = DEV_ACTORS.find((actor) => actor.code === "K")!;
    const g = DEV_ACTORS.find((actor) => actor.code === "G")!;

    expect([...k.permissions].sort()).toEqual(Object.values(Permission).sort());
    expect(world().entitlement(g.personId)).toBeNull();
  });

  it("keep every principal in the own unit, and give only the director every unit", () => {
    const byCode = (code: string) => DEV_ACTORS.find((actor) => actor.code === code)!;
    const wide = DEV_ACTORS.filter((actor) => actor.permissions.includes(Permission.SCOPE_ORGANIZATION)).map((actor) => actor.code);

    expect(byCode("H").unit).toBe(UnitKey.KINDERGARTEN);
    expect(byCode("D").unit).toBe(UnitKey.ELEMENTARY);
    expect(wide.sort()).toEqual(["K", "L"]);
    expect(byCode("L").permissions).toContain(Permission.ATTENDANCE_READ);
  });

  it("gives the Kindergarten homeroom teacher reporting and MTSS read-write access", () => {
    const teacher = DEV_ACTORS.find((actor) => actor.id === "guru-tk")!;

    expect(teacher.permissions).toEqual(expect.arrayContaining([
      Permission.REPORT_READ,
      Permission.REPORT_WRITE,
      Permission.MTSS_READ,
      Permission.MTSS_WRITE,
    ]));
  });

  it("belong to a unit in Central that matches the id of a class unit", () => {
    const data = world();
    const unitIds = new Set(data.classes().map((klass) => klass.unit_id));

    for (const actor of DEV_ACTORS) expect(unitIds.has(data.employeeUnit(actor.personId)!.unit_id)).toBe(true);
    expect(data.employeeUnit("someone-else")).toBeNull();
  });
});

describe("the scenarios", () => {
  const snapshot = (value: DevWorld) => JSON.stringify([value.students(), value.supports(), [...value.data.withoutPermissions]]);

  it("move a student of Grade 1 Alpha to Grade 1 Beta, starting today, in a form the sync accepts", () => {
    const data = world();

    const message = runScenario(data, Scenario.MOVE_STUDENT)!;
    const moved = data.students().find((student) => student.enrollment_start_date !== null)!;

    expect(message).toContain(moved.full_name);
    expect(moved.current_class_id).toBe("dev-class-g1-beta");
    expect(moved.enrollment_start_date).toBe(`${TODAY}T00:00:00+07:00`);
    expect(centralStudentSchema.safeParse(moved).success).toBe(true);
    expect(data.supports().some((support) => support.student_id === moved.id)).toBe(false);
  });

  it("move a different student each time", () => {
    const data = world();

    runScenario(data, Scenario.MOVE_STUDENT);
    runScenario(data, Scenario.MOVE_STUDENT);

    expect(data.students().filter((student) => student.enrollment_start_date !== null)).toHaveLength(2);
  });

  it("remove a student of Grade 1 Beta and his support", () => {
    const data = world();
    const before = data.students().length;

    expect(runScenario(data, Scenario.REMOVE_STUDENT)).toContain("left the school");

    expect(data.students()).toHaveLength(before - 1);
    expect(data.students().filter((student) => student.current_class_id === "dev-class-g1-beta")).toHaveLength(5);
  });

  it("add a student to Grade 1 Alpha, one more each time, with a valid row", () => {
    const data = world();

    runScenario(data, Scenario.ADD_STUDENT);
    runScenario(data, Scenario.ADD_STUDENT);

    const added = data.students().filter((student) => student.id.startsWith("dev-student-new-"));
    expect(added.map((student) => student.id)).toEqual(["dev-student-new-1", "dev-student-new-2"]);
    expect(added.every((student) => student.current_class_id === "dev-class-g1-alpha" && centralStudentSchema.safeParse(student).success)).toBe(true);
  });

  it("hand a support student from Guru SE to Guru SE 2", () => {
    const data = world();

    runScenario(data, Scenario.MOVE_SUPPORT);

    const count = (email: string) => data.supports().filter((support) => support.workforce_member.email === email).length;
    expect([count("guru-se@dev.local"), count("guru-se-dua@dev.local")]).toEqual([2, 2]);
  });

  it("tell it when there is no support student left to hand over", () => {
    const data = world();

    runScenario(data, Scenario.MOVE_SUPPORT);
    runScenario(data, Scenario.MOVE_SUPPORT);
    runScenario(data, Scenario.MOVE_SUPPORT);

    expect(runScenario(data, Scenario.MOVE_SUPPORT)).toContain("no supported student");
  });

  it("take attendance.record from Wali Kelas, once, and only that", () => {
    const data = world();
    const wali = DEV_ACTORS.find((actor) => actor.id === "wali-kelas")!;

    runScenario(data, Scenario.REVOKE_RECORD);

    expect(data.entitlement(wali.personId)!.permissions).toEqual(wali.permissions.filter((key) => key !== Permission.ATTENDANCE_RECORD));
    expect(runScenario(data, Scenario.REVOKE_RECORD)).toContain("already");
    const other = DEV_ACTORS.find((actor) => actor.id === "guru-se")!;
    expect(data.entitlement(other.personId)!.permissions).toEqual(other.permissions);
  });

  it("put everything back, and know nothing else", () => {
    const data = world();
    const start = snapshot(data);

    for (const scenario of [Scenario.MOVE_STUDENT, Scenario.REMOVE_STUDENT, Scenario.ADD_STUDENT, Scenario.MOVE_SUPPORT, Scenario.REVOKE_RECORD]) runScenario(data, scenario);
    expect(snapshot(data)).not.toBe(start);

    runScenario(data, Scenario.RESET);
    expect(snapshot(data)).toBe(start);
    expect(runScenario(data, "something-else")).toBeNull();
  });
});
