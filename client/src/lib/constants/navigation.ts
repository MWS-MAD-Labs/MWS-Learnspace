import { AlarmClock, Sparkles, BookOpenCheck, ListChecks, CalendarOff, CalendarRange, DoorOpen, FileText, FileCheck, BookText, Target, ClipboardCheck, ClipboardList, ClipboardClock, History, LayoutDashboard, School, Users } from "@lucide/svelte";
import type { Component } from "svelte";
import { AttentionKey } from "./attention.ts";
import { NavLabel, NavSectionLabel } from "./copy.ts";
import { Permission } from "./permissions.ts";
import { Route } from "./routes.ts";

export enum NavSectionId {
  MAIN = "main",
  LEARNING = "learning",
  SPECIAL_EDUCATION = "special-education",
  ADMIN = "admin",
}

export type NavItem = {
  label: NavLabel;
  href: Route;
  icon: Component;
  // One permission, or a list where any one is enough.
  permission: Permission | readonly Permission[];
  // Shows a red dot while this has something waiting for the person.
  attention?: AttentionKey | readonly AttentionKey[];
};

// A section with a label can be collapsed. Without a label it is always open.
export type NavSection = {
  id: NavSectionId;
  label?: NavSectionLabel;
  items: readonly NavItem[];
};

// Add an item when its feature ships, not before. Empty sections are not shown.
export const NAV_SECTIONS: readonly NavSection[] = [
  {
    id: NavSectionId.MAIN,
    items: [{ label: NavLabel.DASHBOARD, href: Route.HOME, icon: LayoutDashboard, permission: Permission.USE }],
  },
  {
    id: NavSectionId.LEARNING,
    label: NavSectionLabel.LEARNING,
    items: [
      { label: NavLabel.CLASSES, href: Route.CLASSES, icon: School, permission: Permission.USE },
      {
        label: NavLabel.ATTENDANCE_REQUESTS,
        href: Route.ATTENDANCE_REQUESTS,
        icon: ClipboardCheck,
        permission: [Permission.ATTENDANCE_RECORD, Permission.ATTENDANCE_MANAGE, Permission.ATTENDANCE_APPROVE],
      },
    ],
  },
  {
    id: NavSectionId.SPECIAL_EDUCATION,
    label: NavSectionLabel.SPECIAL_EDUCATION,
    items: [
      {
        label: NavLabel.OBSERVATIONS,
        href: Route.OBSERVATIONS,
        icon: ClipboardList,
        permission: [Permission.OBSERVATION_READ, Permission.OBSERVATION_RECORD],
      },
      { label: NavLabel.IEP, href: Route.IEP, icon: Target, permission: Permission.IEP_READ, attention: [AttentionKey.IEP, AttentionKey.IEP_WORK] },
      { label: NavLabel.CLASS_REPORT_REVIEW, href: Route.CLASS_REPORT_REVIEW, icon: FileCheck, permission: [Permission.REPORT_MANAGE, Permission.REPORT_APPROVE] },
      { label: NavLabel.CLASS_REPORT_TEXTS, href: Route.CLASS_REPORT_TEXTS, icon: BookText, permission: Permission.REPORT_WRITE },
      { label: NavLabel.PC_STUDENTS, href: Route.PC_STUDENTS, icon: Sparkles, permission: Permission.PC_MENTOR },
      { label: NavLabel.IEP_NARRATIVES, href: Route.IEP_NARRATIVES, icon: FileText, permission: Permission.IEP_WRITE },
    ],
  },
  {
    id: NavSectionId.ADMIN,
    label: NavSectionLabel.ADMIN,
    items: [
      { label: NavLabel.DIRECTORY, href: Route.DIRECTORY, icon: Users, permission: Permission.DIRECTORY_READ },
      { label: NavLabel.HOLIDAYS, href: Route.HOLIDAYS, icon: CalendarOff, permission: Permission.ATTENDANCE_MANAGE },
      { label: NavLabel.SCHOOL_HOURS, href: Route.SCHOOL_HOURS, icon: AlarmClock, permission: Permission.ATTENDANCE_MANAGE },
      { label: NavLabel.SCHOOL_WEEKS, href: Route.SCHOOL_WEEKS, icon: CalendarRange, permission: Permission.IEP_CALENDAR },
      { label: NavLabel.MTSS_CATALOG, href: Route.MTSS_CATALOG, icon: ListChecks, permission: Permission.MTSS_MANAGE },
      { label: NavLabel.REPORT_SUBJECTS, href: Route.REPORT_SUBJECTS, icon: BookOpenCheck, permission: Permission.REPORT_MANAGE },
      { label: NavLabel.FAMILY_PORTAL, href: Route.FAMILY_PORTAL, icon: DoorOpen, permission: Permission.GUARDIAN_READ },
      { label: NavLabel.AUDIT_LOG, href: Route.AUDIT, icon: History, permission: Permission.AUDIT_READ },
      { label: NavLabel.OBSERVATION_LOG, href: Route.OBSERVATION_AUDIT, icon: ClipboardClock, permission: Permission.AUDIT_READ },
    ],
  },
];
