import { keepFresh, watchSession } from "mws-central-auth/client";
import { fetchMe } from "#lib/api/auth-api.ts";
import { SessionStatus } from "#lib/constants/auth.ts";
import { redirectToSso } from "#lib/utils/sso.ts";
import type { Me } from "#lib/validation/auth.ts";

class SessionStore {
  status = $state<SessionStatus>(SessionStatus.LOADING);
  user = $state<Me | null>(null);
  #stopLifecycle: (() => void) | null = null;

  async load() {
    this.status = SessionStatus.LOADING;
    const result = await fetchMe();
    this.status = result.status;

    if (result.status === SessionStatus.AUTHENTICATED) {
      this.user = result.user;
      this.#startLifecycle(result.user);
    } else if (result.status === SessionStatus.REDIRECTING) {
      redirectToSso();
    }
  }

  retry() {
    return this.load();
  }

  stop() {
    this.#stopLifecycle?.();
    this.#stopLifecycle = null;
  }

  // Keeps the Hub token fresh and notices a sign-out done in another app.
  #startLifecycle(user: Me) {
    if (this.#stopLifecycle) return;

    const stopFresh = keepFresh({
      refreshUrl: user.hub.refresh_url,
      initialExpiresIn: user.expires_in,
      onEnded: redirectToSso,
    });
    const stopWatch = watchSession({
      check: async () => (await fetchMe()).status === SessionStatus.AUTHENTICATED,
      onRevoked: redirectToSso,
    });

    this.#stopLifecycle = () => {
      stopFresh();
      stopWatch();
    };
  }
}

export const session = new SessionStore();
