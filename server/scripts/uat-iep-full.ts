import { SCHOOL_TIME_ZONE } from "../src/constants/attendance";
import { actorById } from "../src/dev-stack/actors";
import { principalOf } from "../src/dev-stack/seed-app";
import { resetIepOfStudent, seedIepFull } from "../src/dev-stack/seed-iep-full";
import { UNITS } from "../src/dev-stack/world";
import { prismaClient } from "../src/lib/prisma";
import { todayIn } from "../src/utils/date";

// Adds a whole semester of the IEP to the third student of guru-se in the UAT: the Plan IEP approved and signed, every week that began by today
// written and approved with a photo, the months approved and sent to the guardians (the last one waits to be sent), the mid semester report sent,
// and the semester report written. It adds only to a student with no Plan IEP yet, and refuses any database that is not for UAT.
//   bun run uat:iep-full                  the third student of guru-se (place 2)
//   bun run uat:iep-full --student 2      another place in the list of guru-se
//   bun run uat:iep-full --reset          takes away the IEP the student has and writes the semester again
const NAME_PATTERN = /^[a-z0-9_]*uat[a-z0-9_]*$/;
const name = new URL(process.env.DATABASE_URL ?? "postgresql://x/none").pathname.slice(1);
if (!NAME_PATTERN.test(name)) throw new Error(`Refusing to write to database "${name}": its name must contain "uat".`);

const option = (flag: string, fallback: string) => {
  const at = process.argv.indexOf(flag);
  return at >= 0 ? (process.argv[at + 1] ?? fallback) : fallback;
};

let exitCode = 0;
try {
  const unitCentralId = new Map(UNITS.map((unit) => [unit.key, unit.id]));
  const principal = async (id: string) => {
    const actor = actorById(id)!;
    return principalOf(actor, unitCentralId.get(actor.unit)!);
  };
  const teacher = await principal("guru-se");
  const coordinator = await principal("koordinator-se");
  const director = await principal("kepala-sekolah");
  const supported = await prismaClient.studentSupport.findMany({ where: { member_email: "guru-se@dev.local" }, include: { student: true }, orderBy: [{ member_email: "asc" }, { student: { central_id: "asc" } }] });
  const student = supported[Number(option("--student", "2"))]?.student;
  if (!student) throw new Error("guru-se has no student at that place.");
  // Writes the semester again over a student that has it already, after taking away what the IEP of the student held.
  if (process.argv.includes("--reset")) await resetIepOfStudent(student.id);
  const result = await seedIepFull({ today: todayIn(SCHOOL_TIME_ZONE), studentId: student.id, teacher, coordinator, director });
  console.log(JSON.stringify({ student: student.full_name, studentId: student.id, ...result }, null, 2));
} catch (error) {
  console.error(`UAT IEP full failed: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`);
  exitCode = 1;
} finally {
  await prismaClient.$disconnect();
}
process.exit(exitCode);
