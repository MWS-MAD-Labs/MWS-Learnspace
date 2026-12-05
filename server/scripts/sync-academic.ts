import { AcademicSyncService } from "../src/service/academic-sync-service";
import { ClassSyncService } from "../src/service/class-sync-service";
import { StudentSyncService } from "../src/service/student-sync-service";
import { GuardianSyncService } from "../src/service/guardian-sync-service";
import { SupportSyncService } from "../src/service/support-sync-service";
import { PcSyncService } from "../src/service/pc-sync-service";
import { IepCatalogSyncService } from "../src/service/iep-catalog-sync-service";
import { prismaClient } from "../src/lib/prisma";
import { redis } from "../src/lib/redis";

const DRY_RUN_FLAG = "--dry-run";

// Years, classes, students, then support teachers and guardians: each refers to the one before.
let exitCode = 0;
try {
  const dryRun = process.argv.includes(DRY_RUN_FLAG);
  const academicYears = await AcademicSyncService.syncAcademicYears({ dryRun });
  const classes = await ClassSyncService.syncClasses({ dryRun });
  const students = await StudentSyncService.syncStudents({ dryRun });
  const supports = await SupportSyncService.syncSupports({ dryRun });
  const pc = await PcSyncService.syncPc({ dryRun });
  const guardians = await GuardianSyncService.syncGuardians({ dryRun });
  const iepCatalog = await IepCatalogSyncService.syncIepCatalog({ dryRun });
  console.log(JSON.stringify({ academic_years: academicYears, classes, students, supports, pc, guardians, iep_catalog: iepCatalog }, null, 2));
} catch (error) {
  console.error(`Academic sync failed: ${String(error)}`);
  exitCode = 1;
} finally {
  await prismaClient.$disconnect();
  redis.disconnect();
}
process.exit(exitCode);
