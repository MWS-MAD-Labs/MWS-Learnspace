import { MtssView } from "#lib/constants/mtss.ts";
import { Permission } from "#lib/constants/permissions.ts";

// MTSS opens on the classes of the unit for a manager, and on the students a teacher works with for everyone else.
// Nothing for someone who may not read MTSS.
export const mtssView = (permissions: readonly string[]): MtssView | null => {
  if (!permissions.includes(Permission.MTSS_READ)) return null;
  return permissions.includes(Permission.MTSS_MANAGE) ? MtssView.CLASSES : MtssView.STUDENTS;
};

// How long a student has had an open MTSS case is only for someone who may read MTSS.
export const canSeeDuration = (permissions: readonly string[]) => permissions.includes(Permission.MTSS_READ);
