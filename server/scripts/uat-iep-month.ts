import { SCHOOL_TIME_ZONE } from "../src/constants/attendance";
import { actorById } from "../src/dev-stack/actors";
import { principalOf } from "../src/dev-stack/seed-app";
import { refreshIepMonthText, seedIepMonth } from "../src/dev-stack/seed-iep-month";
import { UNITS } from "../src/dev-stack/world";
import { prismaClient } from "../src/lib/prisma";
import { todayIn } from "../src/utils/date";

// Adds one whole month of the IEP to a student of the UAT: an approved Plan IEP with five goals, every week written and approved, photos, and the monthly report with its
// narrative. It clears nothing, and refuses any database that is not for UAT.
//   bun run uat:iep-month                                  the second student of guru-se, October 2026
//   bun run uat:iep-month --month 2026-09 --student 1      another month, the student by his place in the list of guru-se
//   bun run uat:iep-month --refresh                        writes the observation and the recommendations again into the monthly report that is there
const NAME_PATTERN = /^[a-z0-9_]*uat[a-z0-9_]*$/;
const name = new URL(process.env.DATABASE_URL ?? "postgresql://x/none").pathname.slice(1);
if (!NAME_PATTERN.test(name)) throw new Error(`Refusing to write to database "${name}": its name must contain "uat".`);

const option = (flag: string, fallback: string) => {
  const at = process.argv.indexOf(flag);
  return at >= 0 ? (process.argv[at + 1] ?? fallback) : fallback;
};

let exitCode = 0;
try {
  const month = option("--month", "2026-10");
  const position = Number(option("--student", "1"));
  const unitCentralId = new Map(UNITS.map((unit) => [unit.key, unit.id]));
  const principal = async (id: string) => {
    const actor = actorById(id)!;
    return principalOf(actor, unitCentralId.get(actor.unit)!);
  };
  const teacher = await principal("guru-se");
  const coordinator = await principal("koordinator-se");
  const supported = await prismaClient.studentSupport.findMany({ where: { member_email: "guru-se@dev.local" }, include: { student: true }, orderBy: [{ member_email: "asc" }, { student: { central_id: "asc" } }] });
  const student = supported[position]?.student;
  if (!student) throw new Error(`guru-se has no student at place ${position}.`);
  if (process.argv.includes("--refresh")) {
    console.log(JSON.stringify({ student: student.full_name, month, reportId: await refreshIepMonthText({ month, studentId: student.id, teacher }) }, null, 2));
    process.exit(0);
  }
  const result = await seedIepMonth({ today: todayIn(SCHOOL_TIME_ZONE), month, studentId: student.id, teacher, coordinator });
  console.log(JSON.stringify({ student: student.full_name, studentId: student.id, month, ...result }, null, 2));
} catch (error) {
  console.error(`UAT IEP month failed: ${String(error)}`);
  exitCode = 1;
} finally {
  await prismaClient.$disconnect();
}
process.exit(exitCode);
