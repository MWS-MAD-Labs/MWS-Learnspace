import { IepRevisionText } from "#lib/constants/copy.ts";
import { IepRevisionTarget } from "#lib/constants/iep.ts";

// The address says the week is looked at as a review, to ask for a revision field by field.
export const REVISE_PARAM = "revise";

const FIELD: Record<IepRevisionTarget, IepRevisionText> = {
  [IepRevisionTarget.SCORE]: IepRevisionText.FIELD_SCORE,
  [IepRevisionTarget.STRATEGY]: IepRevisionText.FIELD_STRATEGY,
  [IepRevisionTarget.RESPONSE]: IepRevisionText.FIELD_RESPONSE,
  [IepRevisionTarget.STRENGTHS]: IepRevisionText.FIELD_STRENGTHS,
  [IepRevisionTarget.CHALLENGES]: IepRevisionText.FIELD_CHALLENGES,
  [IepRevisionTarget.SPECIAL_NOTE]: IepRevisionText.FIELD_SPECIAL_NOTE,
  [IepRevisionTarget.HOME_POINT]: IepRevisionText.FIELD_HOME_POINT,
  [IepRevisionTarget.PHOTO]: IepRevisionText.FIELD_PHOTO,
};

// What a point of a revision is about, in words: "Strengths", "Home-School Point 2".
export const revisionFieldLabel = (item: { target: IepRevisionTarget; ref: string | null }): string => (item.target === IepRevisionTarget.HOME_POINT ? `${FIELD[item.target]} ${Number(item.ref) + 1}` : FIELD[item.target]);
