import { Permission } from "../permissions";
import { Scenario } from "./constants";
import { DevWorld } from "./world";

// Changes to the fake Central that the UAT scenarios ask for. Each one says what it did, or why it did nothing.
// Learnspace sees the change at its next sync: `bun run uat:sync`.
const isoMoment = (date: string) => `${date}T00:00:00+07:00`;

function moveStudent(world: DevWorld): string {
  const { data } = world;
  const from = data.classes.find((klass) => klass.key === "g1-alpha")!;
  const to = data.classes.find((klass) => klass.key === "g1-beta")!;
  const supported = new Set(data.supports.map((support) => support.student_id));
  const student = data.students.find((item) => item.current_class_id === from.class_id && !supported.has(item.id) && item.enrollment_start_date === null);
  if (!student) return "No student is left in Grade 1 Alpha to move.";
  student.current_class_id = to.class_id;
  student.enrollment_start_date = isoMoment(world.today());
  return `${student.full_name} now sits in ${to.class_name}, starting today.`;
}

function removeStudent(world: DevWorld): string {
  const { data } = world;
  const klass = data.classes.find((item) => item.key === "g1-beta")!;
  const student = [...data.students].reverse().find((item) => item.current_class_id === klass.class_id);
  if (!student) return "Grade 1 Beta has no students left to remove.";
  data.students = data.students.filter((item) => item.id !== student.id);
  data.supports = data.supports.filter((support) => support.student_id !== student.id);
  return `${student.full_name} left the school (no longer listed by Central).`;
}

function addStudent(world: DevWorld): string {
  const { data } = world;
  const klass = data.classes.find((item) => item.key === "g1-alpha")!;
  const n = data.students.filter((student) => student.id.startsWith("dev-student-new-")).length + 1;
  data.students.push({
    id: `dev-student-new-${n}`,
    person_id: `d3a30000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    nis: `27${String(n).padStart(5, "0")}`,
    full_name: `New Student ${n}`,
    nick_name: `New ${n}`,
    email: `new.student.${n}@students.dev.local`,
    gender: n % 2 === 0 ? "MALE" : "FEMALE",
    status: "ACTIVE",
    current_grade_id: klass.grade_id,
    current_class_id: klass.class_id,
    enrollment_start_date: isoMoment(world.today()),
  });
  return `New Student ${n} joined ${klass.class_name}, starting today.`;
}

function moveSupport(world: DevWorld): string {
  const { data } = world;
  const to = data.supports.find((support) => support.workforce_member.email === "guru-se-dua@dev.local");
  const support = data.supports.find((item) => item.workforce_member.email === "guru-se@dev.local");
  if (!support || !to) return "Guru SE has no supported student left to move.";
  support.workforce_member = to.workforce_member;
  const student = data.students.find((item) => item.id === support.student_id);
  return `${student?.full_name ?? support.student_id} is now supported by Guru SE 2.`;
}

function revokeRecord(world: DevWorld): string {
  const removed = world.data.withoutPermissions.get("wali-kelas") ?? [];
  if (removed.includes(Permission.ATTENDANCE_RECORD)) return "Wali Kelas already lost the right to record attendance.";
  world.data.withoutPermissions.set("wali-kelas", [...removed, Permission.ATTENDANCE_RECORD]);
  return "Wali Kelas lost the right to record attendance. It shows at the next login or after the cache of about a minute.";
}

export function runScenario(world: DevWorld, scenario: string): string | null {
  switch (scenario) {
    case Scenario.MOVE_STUDENT:
      return moveStudent(world);
    case Scenario.REMOVE_STUDENT:
      return removeStudent(world);
    case Scenario.ADD_STUDENT:
      return addStudent(world);
    case Scenario.MOVE_SUPPORT:
      return moveSupport(world);
    case Scenario.REVOKE_RECORD:
      return revokeRecord(world);
    case Scenario.RESET:
      world.reset();
      return "Everything is back to how the stack started.";
    default:
      return null;
  }
}
