import { TextEditText } from "#lib/constants/copy.ts";
import { confirm } from "./confirm.svelte.ts";

// A text put in from the library replaces what is written, so it asks first when something is written; an empty box is filled without asking.
export const mayReplaceText = (filled: boolean): Promise<boolean> | boolean =>
  filled ? confirm.ask({ title: TextEditText.REPLACE_TITLE, message: TextEditText.REPLACE_MESSAGE, confirmLabel: TextEditText.REPLACE_CONFIRM }) : true;

// Emptying a box takes away what is written in it, so it asks first.
export const mayClearText = (): Promise<boolean> =>
  confirm.ask({ title: TextEditText.CLEAR_TITLE, message: TextEditText.CLEAR_MESSAGE, confirmLabel: TextEditText.CLEAR_CONFIRM });
