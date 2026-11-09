import { fetchGuardianMe, signOutGuardian } from "#lib/api/guardian-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { GuardianSessionStatus } from "#lib/constants/guardian.ts";
import type { GuardianMe } from "#lib/validation/guardian.ts";

class GuardianSessionStore {
  status = $state<GuardianSessionStatus>(GuardianSessionStatus.LOADING);
  me = $state<GuardianMe | null>(null);

  async load() {
    this.status = GuardianSessionStatus.LOADING;
    const result = await fetchGuardianMe();
    if (result.status === LoadStatus.OK) return this.signedIn(result.data);
    this.me = null;
    this.status = result.status === LoadStatus.REDIRECTING || result.status === LoadStatus.NOT_FOUND ? GuardianSessionStatus.SIGNED_OUT : GuardianSessionStatus.UNAVAILABLE;
  }

  signedIn(me: GuardianMe) {
    this.me = me;
    this.status = GuardianSessionStatus.SIGNED_IN;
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
