import { TEACHER_ROLE_LABEL, type TeacherRole } from "#lib/constants/academic.ts";
import { CatalogText, FocusAreaText, GoalCatalogText, StrategyCatalogText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { CatalogShow } from "#lib/constants/mtss.ts";
import { Route, MTSS_CATALOG_GOALS_ROUTE, MTSS_CATALOG_STRATEGIES_ROUTE } from "#lib/constants/routes.ts";
import { Permission } from "#lib/constants/permissions.ts";
import type { FocusAreaBody, MtssFocusAreaCatalog } from "#lib/validation/mtss.ts";

// At the end of the filters: "32 goals".
export const catalogCount = (total: number, one: CatalogText, many: CatalogText) => `${total} ${total === 1 ? one : many}`;

export const SHOW_LABEL: Record<CatalogShow, CatalogText> = {
  [CatalogShow.ACTIVE]: CatalogText.SHOW_ACTIVE,
  [CatalogShow.RETIRED]: CatalogText.SHOW_RETIRED,
  [CatalogShow.ALL]: CatalogText.SHOW_ALL,
};

// One rule of who may use a focus area, as it is edited: the subject and the job position by their key and name, the role by its
// value. An empty text means the rule does not look at that.
export type RuleForm = { subject_key: string; job_position: string; role: TeacherRole | "" };
export type FocusAreaForm = { name: string; is_universal: boolean; rules: RuleForm[] };

export const emptyRule = (): RuleForm => ({ subject_key: "", job_position: "", role: "" });
export const emptyFocusAreaForm = (): FocusAreaForm => ({ name: "", is_universal: false, rules: [] });

export const focusAreaFormFrom = (area: MtssFocusAreaCatalog): FocusAreaForm => ({
  name: area.name,
  is_universal: area.is_universal,
  rules: area.rules.map((rule) => ({ subject_key: rule.subject?.key ?? "", job_position: rule.job_position ?? "", role: rule.role ?? "" })),
});

const keyOf = (rule: RuleForm) => `${rule.subject_key.trim().toLowerCase()}|${rule.job_position.trim().toLowerCase()}|${rule.role}`;
const isEmptyRule = (rule: RuleForm) => rule.subject_key === "" && rule.job_position === "" && rule.role === "";

export type FocusAreaErrors = { name?: string; rules: Record<number, string> };

// What is wrong with a focus area: a name, rules that look at something, and no rule twice. A rule with nothing in it is wrong too,
// and the form points at it as soon as it is added, since an empty rule lets no one in.
export function focusAreaErrors(form: FocusAreaForm): FocusAreaErrors {
  const errors: FocusAreaErrors = { rules: {} };
  if (form.name.trim() === "" || form.name.trim().length > LIMITS.MTSS_FOCUS_AREA_NAME_MAX) errors.name = FocusAreaText.NAME;
  const seen = new Set<string>();
  form.rules.forEach((rule, index) => {
    if (isEmptyRule(rule)) errors.rules[index] = FocusAreaText.RULE_EMPTY;
    else if (seen.has(keyOf(rule))) errors.rules[index] = FocusAreaText.RULE_TWICE;
    seen.add(keyOf(rule));
  });
  return errors;
}

export const hasFocusAreaErrors = (errors: FocusAreaErrors) => errors.name !== undefined || Object.keys(errors.rules).length > 0;

export const focusAreaBody = (form: FocusAreaForm): FocusAreaBody => ({
  name: form.name.trim(),
  is_universal: form.is_universal,
  rules: form.rules.map((rule) => ({
    ...(rule.subject_key !== "" ? { subject_key: rule.subject_key } : {}),
    ...(rule.job_position !== "" ? { job_position: rule.job_position } : {}),
    ...(rule.role !== "" ? { role: rule.role } : {}),
  })),
});

// Whether the form differs from the focus area it was opened from, so that Save is on only when it would change something.
export function focusAreaChanged(form: FocusAreaForm, area: MtssFocusAreaCatalog): boolean {
  const now = focusAreaFormFrom(area);
  return form.name.trim() !== now.name || form.is_universal !== now.is_universal || JSON.stringify(form.rules) !== JSON.stringify(now.rules);
}

// One rule as a line a person reads: what it looks at, joined with "and".
export function ruleText(rule: MtssFocusAreaCatalog["rules"][number]): string {
  const parts = [rule.subject ? `${FocusAreaText.SUBJECT} ${rule.subject.name}` : "", rule.job_position ? `${FocusAreaText.JOB_POSITION} ${rule.job_position}` : "", rule.role ? `${FocusAreaText.ROLE} ${TEACHER_ROLE_LABEL[rule.role]}` : ""];
  return parts.filter((part) => part !== "").join(" and ");
}

// The parts of the catalog, as tabs. Only a manager has the catalog, and it has more than one part.
export const catalogTabs = (permissions: readonly string[]) =>
  permissions.includes(Permission.MTSS_MANAGE)
    ? [
        { label: GoalCatalogText.TAB_FOCUS_AREAS, href: Route.MTSS_CATALOG as string },
        { label: GoalCatalogText.TAB_GOALS, href: MTSS_CATALOG_GOALS_ROUTE },
        { label: StrategyCatalogText.TAB_STRATEGIES, href: MTSS_CATALOG_STRATEGIES_ROUTE },
      ]
    : [];
