import { fetchGuardianMe, fetchGuardianPortalStatus, signOutGuardian } from "#lib/api/guardian-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { GuardianText } from "#lib/constants/copy.ts";
import { GuardianSessionStatus } from "#lib/constants/guardian.ts";
import type { GuardianMe } from "#lib/validation/guardian.ts";

class GuardianSessionStore {
  status = $state<GuardianSessionStatus>(GuardianSessionStatus.LOADING);
  me = $state<GuardianMe | null>(null);
  // Why the portal is closed, while it is.
  closedMessage = $state<string>(GuardianText.CLOSED_FALLBACK);

  async load() {
    this.status = GuardianSessionStatus.LOADING;
    const result = await fetchGuardianMe();
    if (result.status === LoadStatus.OK) return this.signedIn(result.data);
    if (result.status === LoadStatus.FORBIDDEN) return this.closed();
    this.me = null;
    this.status = result.status === LoadStatus.REDIRECTING || result.status === LoadStatus.NOT_FOUND ? GuardianSessionStatus.SIGNED_OUT : GuardianSessionStatus.UNAVAILABLE;
  }

  signedIn(me: GuardianMe) {
    this.me = me;
    this.status = GuardianSessionStatus.SIGNED_IN;
  }

  // The portal is outside its hours. The session stays, so the guardian is let in again when it opens.
  async closed() {
    this.status = GuardianSessionStatus.CLOSED;
    const portal = await fetchGuardianPortalStatus();
    this.closedMessage = portal.message ?? GuardianText.CLOSED_FALLBACK;
  }

  // A session that ended while the guardian was reading: back to sign in.
  ended() {
    this.me = null;
    this.status = GuardianSessionStatus.SIGNED_OUT;
  }

  async signOut() {
    await signOutGuardian();
    this.ended();
  }
}

export const guardianSession = new GuardianSessionStore();
