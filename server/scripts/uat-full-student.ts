import { mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { actorById } from "../src/dev-stack/actors";
import { principalOf } from "../src/dev-stack/seed-app";
import { UNITS } from "../src/dev-stack/world";
import type { PeriodKind } from "../src/constants/class-report";
import { prismaClient } from "../src/lib/prisma";
import { redis } from "../src/lib/redis";
import { ClassReportSheetService } from "../src/service/class-report-sheet-service";
import { MidSemesterSheetService } from "../src/service/mid-semester-sheet-service";

// One student with everything written, to see how the IEP and the reports of a school year look: Kirana Kusuma of Grade 1 Alpha (the third student of guru-se).
//   1. the IEP of the semester, every week, every month, the mid semester report and the semester report of the IEP (uat:iep-full)
//   2. the monthly reports of September, October and November with the highlights and the photos (uat:class-report)
//   3. the Mid Semester and the Semester report of the class, written, approved and sent to the guardians (uat:mid-report and uat:semester-report)
//   4. the PDFs of the monthly, the mid semester and the semester report of Kirana, written to a folder to open at once
// It refuses any database that is not for UAT, and runs the scripts above, so it needs `uat:stack` running and `uat:sync` done.
//   bun run uat:full-student                 writes what is not written yet
//   bun run uat:full-student --reset         writes the monthly, the mid semester and the semester reports of the class again
//   bun run uat:full-student --reset-iep     writes the IEP of the student again
//   bun run uat:full-student --out ~/folder  the folder of the PDFs (default ~/uat-kirana-reports)
const NAME_PATTERN = /^[a-z0-9_]*uat[a-z0-9_]*$/;
const name = new URL(process.env.DATABASE_URL ?? "postgresql://x/none").pathname.slice(1);
if (!NAME_PATTERN.test(name)) throw new Error(`Refusing to write to database "${name}": its name must contain "uat".`);

const reset = process.argv.includes("--reset");
const resetIep = process.argv.includes("--reset-iep");
const outAt = process.argv.indexOf("--out");
const outDir = (outAt >= 0 ? (process.argv[outAt + 1] ?? "") : "").replace(/^~/, homedir()) || join(homedir(), "uat-kirana-reports");
const FULL_STUDENT = "Kirana Kusuma";

async function run(script: string, args: string[] = []) {
  console.log(`\n== ${script} ${args.join(" ")}`);
  const child = Bun.spawn(["bun", "--env-file=.env.uat", "run", `scripts/${script}`, ...args], { stdout: "inherit", stderr: "inherit", env: process.env });
  if ((await child.exited) !== 0) throw new Error(`${script} failed`);
}

let exitCode = 0;
try {
  // The IEP is written once: a student who has it already is left as is, unless it is asked again.
  const kirana = await prismaClient.student.findFirstOrThrow({ where: { full_name: FULL_STUDENT, class: { name: { contains: "Alpha" }, grade: { name: "Grade 1" } } }, select: { id: true } });
  if (resetIep || (await prismaClient.iepProgram.count({ where: { student_id: kirana.id } })) === 0) await run("uat-iep-full.ts", resetIep ? ["--reset"] : []);
  else console.log("\n== the IEP of the student is written already (--reset-iep writes it again)");
  await run("uat-class-report.ts", reset ? ["--reset"] : []);
  await run("uat-mid-report.ts", [...(reset ? ["--reset"] : []), "--approve", "--send"]);
  await run("uat-mid-report.ts", ["--semester", ...(reset ? ["--reset"] : []), "--approve", "--send"]);

  const unitCentralId = new Map(UNITS.map((unit) => [unit.key, unit.id]));
  const actor = actorById("wali-kelas")!;
  const homeroom = await principalOf(actor, unitCentralId.get(actor.unit)!);
  const klass = await prismaClient.class.findFirstOrThrow({ where: { name: { contains: "Alpha" }, grade: { name: "Grade 1" } }, select: { id: true } });
  const student = await prismaClient.student.findFirstOrThrow({ where: { class_id: klass.id, full_name: FULL_STUDENT }, select: { id: true } });
  const semester = await prismaClient.semester.findFirstOrThrow({ where: { position: 1 }, orderBy: { start_date: "asc" }, select: { id: true } });
  mkdirSync(outDir, { recursive: true });
  const written: string[] = [];
  const save = (file: string, bytes: Uint8Array) => {
    writeFileSync(join(outDir, file), bytes);
    written.push(join(outDir, file));
  };
  for (const month of ["2026-09", "2026-10", "2026-11"]) save(`monthly-${month}.pdf`, (await ClassReportSheetService.pdf(klass.id, month, student.id, homeroom)).bytes);
  for (const kind of ["MID_SEMESTER", "SEMESTER"] as const satisfies readonly PeriodKind[]) {
    const sheet = await MidSemesterSheetService.forStudent(kind, klass.id, semester.id, student.id, homeroom);
    save(`${kind === "SEMESTER" ? "semester" : "mid-semester"}.pdf`, (await MidSemesterSheetService.pdfOf(sheet)).bytes);
  }
  await redis.flushdb();
  const app = "http://localhost:5181";
  console.log(
    JSON.stringify(
      {
        student: FULL_STUDENT,
        pdfs: written,
        pages: {
          monthly_report: `${app}/classes/${klass.id}/monthly-report/students/${student.id}?month=2026-11`,
          mid_semester: `${app}/classes/${klass.id}/mid-semester/students/${student.id}?semester=${semester.id}`,
          semester: `${app}/classes/${klass.id}/semester/students/${student.id}?semester=${semester.id}`,
          iep: `${app}/iep/students/${student.id}`,
        },
      },
      null,
      2,
    ),
  );
} catch (error) {
  console.error(`UAT full student failed: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`);
  exitCode = 1;
} finally {
  await prismaClient.$disconnect();
  redis.disconnect();
}
process.exit(exitCode);
