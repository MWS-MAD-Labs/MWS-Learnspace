import { fetchGuardianPortalStatus, requestGuardianCode, signInWithGuardianLink, verifyGuardianCode } from "#lib/api/guardian-api.ts";
import { GuardianText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { GuardianSignInResult, GuardianStep } from "#lib/constants/guardian.ts";
import { maskEmail } from "#lib/utils/guardian.ts";
import { guardianCodeError, guardianEmailError } from "#lib/validation/guardian.ts";
import { guardianSession } from "./guardian-session.svelte.ts";

const SECOND_MS = 1000;

export class GuardianSignInState {
  step = $state<GuardianStep>(GuardianStep.EMAIL);
  email = $state("");
  code = $state("");
  error = $state("");
  busy = $state(false);
  // A link from a mail is being checked: the form waits.
  linking = $state(false);
  // Whether families can use the portal now, and when not, what the hours are.
  portalOpen = $state(true);
  portalMessage = $state("");
  // Seconds until another code can be asked for, which the server allows once a minute for an address.
  cooldown = $state(0);
  #timer: ReturnType<typeof setInterval> | null = null;

  readonly canSendCode = $derived(this.email.trim() !== "" && !this.busy && this.portalOpen);
  readonly canResend = $derived(!this.busy && this.portalOpen && this.cooldown === 0);
  readonly canVerify = $derived(this.code.length === LIMITS.GUARDIAN_CODE_LENGTH && !this.busy && this.portalOpen);
  readonly maskedEmail = $derived(maskEmail(this.email));

  async loadPortal() {
    const portal = await fetchGuardianPortalStatus();
    this.portalOpen = portal.open;
    this.portalMessage = portal.message ?? "";
  }

  // Signs in with the link from a mail. When it has run out the code form shows, saying so.
  async useLink(token: string) {
    this.linking = true;
    const outcome = await signInWithGuardianLink(token);
    if (outcome.result === GuardianSignInResult.OK) return guardianSession.signedIn(outcome.me);
    this.linking = false;
    if (outcome.result === GuardianSignInResult.CLOSED) return this.#closed();
    this.error = outcome.result === GuardianSignInResult.WRONG_CODE || outcome.result === GuardianSignInResult.INVALID ? GuardianText.LINK_EXPIRED : GuardianText.SIGN_IN_FAILED;
    await this.loadPortal();
  }

  setEmail(value: string) {
    this.email = value;
    this.error = "";
  }

  setCode(value: string) {
    this.code = value.replace(/\D/g, "").slice(0, LIMITS.GUARDIAN_CODE_LENGTH);
    this.error = "";
  }

  #startCooldown() {
    this.destroy();
    this.cooldown = LIMITS.GUARDIAN_CODE_COOLDOWN_SECONDS;
    this.#timer = setInterval(() => {
      this.cooldown = Math.max(this.cooldown - 1, 0);
      if (this.cooldown === 0) this.destroy();
    }, SECOND_MS);
  }

  // The page leaves: the clock stops.
  destroy() {
    if (this.#timer !== null) clearInterval(this.#timer);
    this.#timer = null;
  }

  async #closed() {
    await this.loadPortal();
    this.portalOpen = false;
    if (this.portalMessage === "") this.portalMessage = GuardianText.CLOSED_FALLBACK;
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
      this.#startCooldown();
    } else if (result === GuardianSignInResult.CLOSED) {
      await this.#closed();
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
    if (outcome.result === GuardianSignInResult.OK) {
      this.destroy();
      return guardianSession.signedIn(outcome.me);
    }
    this.code = "";
    if (outcome.result === GuardianSignInResult.CLOSED) return this.#closed();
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
    this.destroy();
    this.cooldown = 0;
    this.step = GuardianStep.EMAIL;
    this.code = "";
    this.error = "";
  }
}
