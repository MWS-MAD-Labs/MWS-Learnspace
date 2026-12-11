import { BookOpen, LayoutDashboard } from "@lucide/svelte";
import { NavLabel, NavSectionLabel } from "#lib/constants/copy.ts";
import { NavSectionId, type NavSection } from "#lib/constants/navigation.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { Route } from "#lib/constants/routes.ts";

export const OTHER_PERMISSION = "learnspace.other" as Permission;

// A section without a label and one with a label, for testing the sidebar shape.
export const testSections: NavSection[] = [
  {
    id: NavSectionId.MAIN,
    items: [{ label: NavLabel.DASHBOARD, href: Route.HOME, icon: LayoutDashboard, permission: Permission.USE }],
  },
  {
    id: NavSectionId.LEARNING,
    label: NavSectionLabel.LEARNING,
    items: [{ label: NavLabel.DASHBOARD, href: Route.AUTH_SSO, icon: BookOpen, permission: OTHER_PERMISSION }],
  },
];
