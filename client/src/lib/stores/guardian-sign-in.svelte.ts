import { requestGuardianCode, verifyGuardianCode } from "#lib/api/guardian-api.ts";
import { GuardianText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { GuardianSignInResult, GuardianStep } from "#lib/constants/guardian.ts";
import { guardianCodeError, guardianEmailError } from "#lib/validation/guardian.ts";
import { guardianSession } from "./guardian-session.svelte.ts";

export class GuardianSignInState {
  step = $state<GuardianStep>(GuardianStep.EMAIL);
  email = $state("");
  code = $state("");
  error = $state("");
  notice = $state("");
  busy = $state(false);

  readonly canSendCode = $derived(this.email.trim() !== "" && !this.busy);
  readonly canVerify = $derived(this.code.length === LIMITS.GUARDIAN_CODE_LENGTH && !this.busy);

  setEmail(value: string) {
    this.email = value;
    this.error = "";
  }

  setCode(value: string) {
    this.code = value.replace(/\D/g, "");
    this.error = "";
  }

  async sendCode() {
    const invalid = guardianEmailError(this.email);
    if (invalid) return void (this.error = invalid);
    this.busy = true;
    const result = await requestGuardianCode(this.email);
    this.busy = false;
    if (result === GuardianSignInResult.OK) {
      this.step = GuardianStep.CODE;
      this.code = "";
      this.error = "";
      this.notice = GuardianText.CODE_SENT;
    } else {
      this.error = result === GuardianSignInResult.INVALID ? GuardianText.EMAIL_INVALID : GuardianText.SIGN_IN_FAILED;
    }
  }

  async verify() {
    const invalid = guardianCodeError(this.code);
    if (invalid) return void (this.error = invalid);
    this.busy = true;
    const outcome = await verifyGuardianCode(this.email, this.code);
    this.busy = false;
    if (outcome.result === GuardianSignInResult.OK) return guardianSession.signedIn(outcome.me);
    this.code = "";
    this.error =
      outcome.result === GuardianSignInResult.WRONG_CODE
        ? GuardianText.CODE_WRONG
        : outcome.result === GuardianSignInResult.TOO_MANY
          ? GuardianText.CODE_TOO_MANY
          : outcome.result === GuardianSignInResult.INVALID
            ? GuardianText.CODE_INVALID
            : GuardianText.SIGN_IN_FAILED;
  }

  useOtherEmail() {
    this.step = GuardianStep.EMAIL;
    this.code = "";
    this.error = "";
    this.notice = "";
  }
}
