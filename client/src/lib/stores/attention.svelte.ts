import type { AttentionKey } from "#lib/constants/attention.ts";
import { sourcesFor, type Attention, type AttentionFlags, type AttentionSource } from "#lib/utils/attention.ts";

const REFRESH_MS = 60_000;

// Which menu items carry a number or a red dot. A page that knows better than the last look says so with set().
export class AttentionState {
  flags = $state<AttentionFlags>({});
  #look: (() => Promise<void>) | null = null;

  set(key: AttentionKey, waiting: Attention) {
    this.flags = { ...this.flags, [key]: waiting };
  }

  async refresh(permissions: readonly string[], sources: Partial<Record<AttentionKey, AttentionSource>>) {
    await Promise.all(
      sourcesFor(permissions, sources).map(async (key) => {
        const waiting = await sources[key]!.load();
        if (waiting !== null) this.set(key, waiting);
      }),
    );
  }

  // Looks now and then every minute while the page is in view. Returns the way to stop.
  start(permissions: readonly string[], sources: Partial<Record<AttentionKey, AttentionSource>>): () => void {
    this.#look = () => this.refresh(permissions, sources);
    void this.#look();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void this.refresh(permissions, sources);
    }, REFRESH_MS);
    return () => {
      clearInterval(timer);
      this.#look = null;
    };
  }

  // Looks right away, after the person decided or sent something. Nothing happens outside the signed in pages.
  again() {
    void this.#look?.();
  }
}

export const attention = new AttentionState();
