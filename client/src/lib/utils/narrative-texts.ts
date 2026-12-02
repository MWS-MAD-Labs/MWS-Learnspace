import { NarrativeTextsText } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { Route } from "#lib/constants/routes.ts";

// The sections of Narrative Texts a person may open: the ones of the IEP for who writes it, the ones of the reports for who writes them.
export function narrativeTabs(permissions: readonly string[]): { label: string; href: string }[] {
  return [
    ...(permissions.includes(Permission.IEP_WRITE) ? [{ label: NarrativeTextsText.TAB_IEP, href: Route.NARRATIVE_TEXTS_IEP }] : []),
    ...(permissions.includes(Permission.REPORT_WRITE) ? [{ label: NarrativeTextsText.TAB_REPORT, href: Route.NARRATIVE_TEXTS_REPORT }] : []),
  ];
}
