import { ErrorText } from "#lib/constants/copy.ts";
import { HttpStatus } from "#lib/constants/ui.ts";

export function errorPageText(status: number) {
  return status === HttpStatus.NOT_FOUND
    ? { title: ErrorText.NOT_FOUND_TITLE, message: ErrorText.NOT_FOUND_MESSAGE }
    : { title: ErrorText.GENERIC_TITLE, message: ErrorText.GENERIC_MESSAGE };
}
