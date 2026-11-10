import { GuardianRoute } from "#lib/constants/routes.ts";
import { GuardianSessionStatus } from "#lib/constants/guardian.ts";
import { GuardianText } from "#lib/constants/copy.ts";
import type { SelectOption } from "./select.ts";
import type { GuardianMe } from "#lib/validation/guardian.ts";

// Where a guardian belongs, given the session and the page. null: stay.
export function guardianRedirect(status: GuardianSessionStatus, pathname: string): string | null {
  const onSignIn = pathname === GuardianRoute.SIGN_IN;
  if (status === GuardianSessionStatus.SIGNED_OUT && !onSignIn) return GuardianRoute.SIGN_IN;
  if (status === GuardianSessionStatus.SIGNED_IN && onSignIn) return GuardianRoute.HOME;
  return null;
}

// One entry per child, and none when there is only one child: nothing to choose.
export function childOptions(children: GuardianMe["children"]): SelectOption[] {
  const seen = new Map(children.map((child) => [child.student_id, child.student_name]));
  if (seen.size < 2) return [];
  return [{ value: "", label: GuardianText.ALL_CHILDREN }, ...[...seen].map(([value, label]) => ({ value, label }))];
}

// "m***@parents.example.com": enough to recognise the address, not enough for someone looking over a shoulder.
export function maskEmail(email: string): string {
  const [local = "", domain = ""] = email.trim().split("@");
  return domain === "" ? email.trim() : `${local.slice(0, 1)}***@${domain}`;
}
