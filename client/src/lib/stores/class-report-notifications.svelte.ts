import { NarrativeKind } from "#lib/constants/class-narrative.ts";

export type ClassReportNotificationFlags = Record<NarrativeKind, boolean>;

const EMPTY: ClassReportNotificationFlags = {
  [NarrativeKind.MONTHLY]: false,
  [NarrativeKind.MID_SEMESTER]: false,
  [NarrativeKind.SEMESTER]: false,
};

export class ClassReportNotificationState {
  flags = $state<Record<string, ClassReportNotificationFlags>>({});

  forClass(classId: string): ClassReportNotificationFlags {
    return this.flags[classId] ?? EMPTY;
  }

  set(classId: string, flags: ClassReportNotificationFlags) {
    this.flags = { ...this.flags, [classId]: flags };
  }
}

export const classReportNotifications = new ClassReportNotificationState();
