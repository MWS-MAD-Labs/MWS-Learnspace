import { mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { actorById } from "../src/dev-stack/actors";
import { principalOf } from "../src/dev-stack/seed-app";
import { UNITS } from "../src/dev-stack/world";
import type { PeriodKind } from "../src/constants/class-report";
import { prismaClient } from "../src/lib/prisma";
import { redis } from "../src/lib/redis";
import { SCHOOL_TIME_ZONE } from "../src/constants/attendance";
import { addDays, formatIsoDate, todayIn } from "../src/utils/date";
import { ClassReportSheetService } from "../src/service/class-report-sheet-service";
import { MidSemesterSheetService } from "../src/service/mid-semester-sheet-service";
import { ReportMonthService } from "../src/service/report-month-service";
import { guardianPdfResponse } from "../src/service/guardian-report-pdf-service";
import { IepReportPublicationService } from "../src/service/iep-report-publication-service";

// One student with everything written, to see how the IEP and the reports of a school year look: Kirana Kusuma of Grade 1 Alpha (the third student of guru-se).
//   1. the IEP of the semester, every week, every month, the mid semester report and the semester report of the IEP (uat:iep-full)
//   2. the monthly reports of the class for every month that has one (July, August, October and November) with the highlights and the photos (uat:narrative)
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
  // The months of the first semester that began and have a monthly report: the Mid Semester and the Semester report take the place of theirs.
  const klass = await prismaClient.class.findFirstOrThrow({ where: { name: { contains: "Alpha" }, grade: { name: "Grade 1" } }, select: { id: true } });
  const semester = await prismaClient.semester.findFirstOrThrow({ where: { position: 1 }, orderBy: { start_date: "asc" }, select: { id: true, start_date: true, end_date: true } });
  const last = [formatIsoDate(semester.end_date), todayIn(SCHOOL_TIME_ZONE)].sort()[0]!.slice(0, 7);
  const months: string[] = [];
  for (let month = formatIsoDate(semester.start_date).slice(0, 7); month <= last; month = addDays(`${month}-01`, 31).slice(0, 7)) {
    if (!(await ReportMonthService.periodOfClass(klass.id, month))) months.push(month);
  }
  // A monthly report is written once as well: a month that is approved is left as it is, unless it is asked again.
  const written = await prismaClient.classNarrative.findMany({ where: { class_id: klass.id, kind: "MONTHLY", status: "APPROVED" }, select: { month: true } });
  const done = new Set(written.flatMap((row) => (row.month ? [formatIsoDate(row.month).slice(0, 7)] : [])));
  const toWrite = reset ? months : months.filter((month) => !done.has(month));
  if (toWrite.length > 0) await run("uat-narrative.ts", [`--months=${toWrite.join(",")}`, ...(reset ? ["--reset"] : [])]);
  else console.log("\n== the monthly reports are written already (--reset writes them again)");
  // The Mid Semester and the Semester report are written once too: one that is approved is left as it is.
  const approved = async (kind: "MID_SEMESTER" | "SEMESTER") => (await prismaClient.classReport.count({ where: { kind, status: "APPROVED", class: { name: { contains: "Alpha" }, grade: { name: "Grade 1" } } } })) > 0;
  if (reset || !(await approved("MID_SEMESTER"))) await run("uat-mid-report.ts", [...(reset ? ["--reset"] : []), "--approve", "--send"]);
  else console.log("\n== the Mid Semester report is approved already (--reset writes it again)");
  if (reset || !(await approved("SEMESTER"))) await run("uat-mid-report.ts", ["--semester", ...(reset ? ["--reset"] : []), "--approve", "--send"]);
  else console.log("\n== the Semester report is approved already (--reset writes it again)");

  const unitCentralId = new Map(UNITS.map((unit) => [unit.key, unit.id]));
  const actor = actorById("wali-kelas")!;
  const homeroom = await principalOf(actor, unitCentralId.get(actor.unit)!);
  const student = await prismaClient.student.findFirstOrThrow({ where: { class_id: klass.id, full_name: FULL_STUDENT }, select: { id: true } });
  mkdirSync(outDir, { recursive: true });
  const files: string[] = [];
  const save = (file: string, bytes: Uint8Array) => {
    writeFileSync(join(outDir, file), bytes);
    files.push(join(outDir, file));
  };
  for (const month of months) save(`monthly-${month}.pdf`, (await ClassReportSheetService.pdf(klass.id, month, student.id, homeroom)).bytes);
  for (const kind of ["MID_SEMESTER", "SEMESTER"] as const satisfies readonly PeriodKind[]) {
    const sheet = await MidSemesterSheetService.forStudent(kind, klass.id, semester.id, student.id, homeroom);
    save(`${kind === "SEMESTER" ? "semester" : "mid-semester"}.pdf`, (await MidSemesterSheetService.pdfOf(sheet)).bytes);
  }
  // The reports of the IEP of the student, as the family gets them (the preview of the guardian copy), one PDF each.
  const iepActor = actorById("guru-se")!;
  const iepPrincipal = await principalOf(iepActor, unitCentralId.get(iepActor.unit)!);
  for (const report of await prismaClient.iepReport.findMany({ where: { student_id: student.id }, orderBy: { period_start: "asc" }, select: { id: true, report_type: true, period_start: true } })) {
    const file = await guardianPdfResponse(await IepReportPublicationService.preview(report.id, iepPrincipal));
    save(`iep-${report.report_type.toLowerCase()}-${report.period_start.toISOString().slice(0, 10)}.pdf`, file.bytes);
  }
  await redis.flushdb();
  const app = "http://localhost:5181";
  console.log(
    JSON.stringify(
      {
        student: FULL_STUDENT,
        pdfs: files,
        pages: {
          monthly_report: `${app}/classes/${klass.id}/monthly-report/students/${student.id}?month=${months.at(-1)}`,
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
