import { IepMonthSectionText } from "#lib/constants/copy.ts";
import { confirm } from "./confirm.svelte.ts";

// A draft made from the weeks replaces what the teacher wrote, so it asks first when something is written; an empty box is filled without asking.
export const mayReplace = (filled: boolean): Promise<boolean> | boolean =>
  filled ? confirm.ask({ title: IepMonthSectionText.DRAFT_REPLACE_TITLE, message: IepMonthSectionText.DRAFT_REPLACE_MESSAGE, confirmLabel: IepMonthSectionText.DRAFT_REPLACE_CONFIRM }) : true;
