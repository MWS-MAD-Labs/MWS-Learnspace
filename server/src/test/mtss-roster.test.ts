import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { TeacherRole, WorkforceMemberType } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { Permission } from "../permissions";
import { deleteTestMtssData } from "./class-fixtures";
import { centralId } from "./academic-fixtures";
import { iepWorld, SECONDARY } from "./iep-world";

const world = iepWorld("mr");
const { call, signIn } = world;
const READER = [Permission.USE, Permission.MTSS_READ];
const MANAGER = [...READER, Permission.MTSS_MANAGE];
const WIDE = [...MANAGER, Permission.SCOPE_ORGANIZATION];

type Row = {
  id: string;
  full_name: string;
  nis: string | null;
  gender: string;
  is_active: boolean;
  grade: { name: string } | null;
  class: { id: string; name: string } | null;
  se_teachers: { person_id: string; name: string; is_you: boolean }[];
  open_since: string | null;
};
type Page<T> = { items: T[]; paging: { total: number; size: number } };
type ClassRow = { id: string; name: string; student_count: number; homeroom: { person_id: string; name: string }[] };

const students = (cookie: string, query = "") => call<Page<Row>>("GET", `/api/mtss/students${query}`, cookie);
const classId = async (label: string) => (await prismaClient.class.findFirstOrThrow({ where: { central_id: centralId(label) } })).id;
const teach = async (label: string, who: { sub: string; email: string }, role: TeacherRole = TeacherRole.HOMEROOM, name = "Teacher") =>
  prismaClient.teachingAssignment.create({
    data: {
      class_id: await classId(label),
      role,
      member_type: WorkforceMemberType.EMPLOYEE,
      member_central_id: `${who.sub}-w`,
      member_person_id: who.sub,
      member_email: who.email,
      member_name: name,
      synced_at: new Date(),
    },
  });

beforeAll(() => world.setup());
afterAll(async () => {
  await prismaClient.teachingAssignment.deleteMany({ where: { class: { central_id: { startsWith: centralId("") } } } });
  await deleteTestMtssData();
  await world.teardown();
});
beforeEach(async () => {
  await prismaClient.teachingAssignment.deleteMany({ where: { class: { central_id: { startsWith: centralId("") } } } });
  await prismaClient.student.updateMany({ where: { id: { in: Object.values(world.ids()) } }, data: { is_active: true } });
});

describe("the student roster", () => {
  it("lists the students a homeroom teacher reaches through the class, with the fields of the roster", async () => {
    await teach("a", world.teacherOne);
    const response = await students(await signIn(world.teacherOne, READER));

    expect(response.status).toBe(200);
    const names = response.body.data!.items.map((row) => row.full_name).sort();
    expect(names).toEqual(["Ana", "Cy", "Dee"]);
    const ana = response.body.data!.items.find((row) => row.full_name === "Ana")!;
    expect(ana).toMatchObject({ gender: "FEMALE", is_active: true, open_since: null });
    expect(ana.grade?.name).toBe("Grade 1");
    expect(ana.se_teachers).toHaveLength(1);
    expect(ana.se_teachers[0]!.person_id).toBe(world.teacherOne.sub);
    expect(ana.se_teachers[0]!.is_you).toBe(true);
    const other = (await students(await signIn(world.coordinator, MANAGER))).body.data!.items.find((row) => row.full_name === "Ana")!;
    expect(other.se_teachers[0]!.is_you).toBe(false);
  });

  it("shows a special education teacher only the students that teacher supports", async () => {
    const response = await students(await signIn(world.teacherTwo, READER));

    expect(response.body.data!.items.map((row) => row.full_name).sort()).toEqual(["Bo", "Dee"]);
  });

  it("shows nothing to a teacher without a class or a student", async () => {
    const response = await students(await signIn(world.coordinatorTwo, READER));
    expect(response.body.data!.items).toEqual([]);
  });

  it("gives a manager the students of the unit only, and the whole school to wide scope", async () => {
    const unit = await students(await signIn(world.coordinator, MANAGER));
    const wide = await students(await signIn(world.coordinatorWide, WIDE));

    expect(unit.body.data!.items.map((row) => row.full_name).sort()).toEqual(["Ana", "Cy", "Dee"]);
    expect(wide.body.data!.items.map((row) => row.full_name)).toEqual(expect.arrayContaining(["Ana", "Bo", "Cy", "Dee"]));
  });

  it("filters by gender and by status, active by default", async () => {
    const cookie = await signIn(world.coordinator, MANAGER);
    await prismaClient.student.update({ where: { id: world.id("cy") }, data: { gender: "MALE" } });
    await prismaClient.student.update({ where: { id: world.id("dee") }, data: { is_active: false } });
    try {
      const male = await students(cookie, "?gender=MALE");
      const active = await students(cookie);
      const inactive = await students(cookie, "?status=INACTIVE");

      expect(male.body.data!.items.map((row) => row.full_name)).toEqual(["Cy"]);
      expect(active.body.data!.items.map((row) => row.full_name).sort()).toEqual(["Ana", "Cy"]);
      expect(inactive.body.data!.items.map((row) => [row.full_name, row.is_active])).toEqual([["Dee", false]]);
    } finally {
      await prismaClient.student.update({ where: { id: world.id("cy") }, data: { gender: "FEMALE" } });
    }
  });

  it("sorts by NIS both ways with empty NIS last, then by name", async () => {
    const cookie = await signIn(world.coordinator, MANAGER);
    await prismaClient.student.update({ where: { id: world.id("ana") }, data: { nis: "200" } });
    await prismaClient.student.update({ where: { id: world.id("cy") }, data: { nis: "100" } });
    await prismaClient.student.update({ where: { id: world.id("dee") }, data: { nis: null } });

    const up = await students(cookie, "?sort=nis&order=asc");
    const down = await students(cookie, "?sort=nis&order=desc");

    expect(up.body.data!.items.map((row) => row.full_name)).toEqual(["Cy", "Ana", "Dee"]);
    expect(down.body.data!.items.map((row) => row.full_name)).toEqual(["Ana", "Cy", "Dee"]);
  });

  it("finds a student by name or NIS and pages with at most 100 a page", async () => {
    const cookie = await signIn(world.coordinator, MANAGER);

    expect((await students(cookie, "?search=ana")).body.data!.items).toHaveLength(1);
    expect((await students(cookie, "?size=2")).body.data!.items).toHaveLength(2);
    expect((await students(cookie, "?size=100")).status).toBe(200);
    expect((await students(cookie, "?size=101")).status).toBe(400);
  });

  it("refuses what it does not know", async () => {
    const cookie = await signIn(world.coordinator, MANAGER);

    for (const query of ["?gender=OTHER", "?status=GONE", "?sort=name", "?order=up", "?extra=1"]) expect((await students(cookie, query)).status).toBe(400);
  });

  it("says since when a student has an open case, from the oldest one", async () => {
    const cookie = await signIn(world.coordinator, MANAGER);
    const open = (area: string) =>
      call<{ id: string }>("POST", "/api/mtss/cases", cookie, {
        student_id: world.id("ana"),
        areas: [area],
        concern: "Reads below",
        strengths: "Kind",
        safety: { immediate_danger: false, safeguarding: false, self_harm_or_threat: false, medical_concern: false, developmental_need: false, formal_request: false },
      });
    const first = await open("LITERACY");
    expect((await open("MATHEMATICS")).status).toBe(201);
    const earlier = new Date(Date.now() - 90 * 86_400_000);
    await prismaClient.mtssCase.update({ where: { id: first.body.data!.id }, data: { opened_at: earlier } });

    const row = (await students(cookie)).body.data!.items.find((item) => item.full_name === "Ana")!;

    expect(row.open_since).toBe(earlier.toISOString());
    const other = (await students(cookie)).body.data!.items.find((item) => item.full_name === "Cy")!;
    expect(other.open_since).toBeNull();
  });
});

describe("the classes of the roster", () => {
  const classes = (cookie: string, query = "") => call<Page<ClassRow>>("GET", `/api/mtss/classes${query}`, cookie);

  it("gives a manager the classes of the unit with the count of students and the homeroom teacher", async () => {
    await teach("a", world.teacherOne, TeacherRole.HOMEROOM, "Teacher One");
    const response = await classes(await signIn(world.coordinator, MANAGER));

    expect(response.status).toBe(200);
    const items = response.body.data!.items;
    expect(items.map((row) => row.name)).toContain("Class a");
    expect(items.map((row) => row.name)).not.toContain("Class b");
    const own = items.find((row) => row.name === "Class a")!;
    expect(own.student_count).toBe(3);
    expect(own.homeroom).toEqual([{ person_id: world.teacherOne.sub, name: "Teacher One" }]);
  });

  it("gives a teacher the classes they teach, and a special education teacher the class of a student they support", async () => {
    await teach("b", world.coordinatorTwo);
    const teacher = await classes(await signIn(world.coordinatorTwo, READER));
    const special = await classes(await signIn(world.teacherTwo, READER));

    expect(teacher.body.data!.items.map((row) => row.name)).toEqual(["Class b"]);
    expect(special.body.data!.items.map((row) => row.name).sort()).toEqual(["Class a", "Class b"]);
    expect(special.body.data!.items.find((row) => row.name === "Class a")!.student_count).toBe(1);
  });

  it("opens the detail with the teachers of the class, for those who may see the class only", async () => {
    await teach("a", world.teacherOne, TeacherRole.HOMEROOM, "Teacher One");
    await teach("a", world.teacherTwo, TeacherRole.SUBJECT_TEACHER, "Teacher Two");
    const id = await classId("a");
    const detail = (cookie: string, target = id) => call<{ name: string; teachers: { name: string; role: string }[] }>("GET", `/api/mtss/classes/${target}`, cookie);

    const own = await detail(await signIn(world.teacherOne, READER));
    expect(own.status).toBe(200);
    expect(own.body.data!.teachers.map((row) => [row.name, row.role])).toEqual([["Teacher One", "HOMEROOM"], ["Teacher Two", "SUBJECT_TEACHER"]]);
    expect((await detail(await signIn(world.coordinator, MANAGER))).status).toBe(200);
    expect((await detail(await signIn(world.coordinatorSecondary, MANAGER, SECONDARY))).status).toBe(403);
    expect((await detail(await signIn(world.coordinatorTwo, READER))).status).toBe(403);
    expect((await detail(await signIn(world.coordinator, MANAGER), "00000000-0000-4000-8000-000000000000")).status).toBe(404);
    expect((await detail(await signIn(world.coordinator, MANAGER), "nope")).status).toBe(400);
  });

  it("filters by name and refuses a query it does not know", async () => {
    const cookie = await signIn(world.coordinator, MANAGER);

    expect((await classes(cookie, "?search=zzz")).body.data!.items).toEqual([]);
    expect((await classes(cookie, "?extra=1")).status).toBe(400);
    expect((await classes(cookie, "?size=101")).status).toBe(400);
  });
});
