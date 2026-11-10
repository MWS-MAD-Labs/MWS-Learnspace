<script lang="ts">
  import type { Snippet } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import GuardianClosedNotice from "#lib/components/guardian/GuardianClosedNotice.svelte";
  import GuardianShell from "#lib/components/guardian/GuardianShell.svelte";
  import { ErrorState, FullPageLoader } from "#lib/components/ui/index.ts";
  import { GuardianText } from "#lib/constants/copy.ts";
  import { GuardianSessionStatus } from "#lib/constants/guardian.ts";
  import { guardianSession } from "#lib/stores/guardian-session.svelte.ts";
  import { guardianRedirect } from "#lib/utils/guardian.ts";

  let { children }: { children: Snippet } = $props();

  const target = $derived(guardianRedirect(guardianSession.status, page.url.pathname));

  $effect(() => {
    void guardianSession.load();
  });

  $effect(() => {
    if (target) void goto(target, { replaceState: true });
  });
</script>

{#if guardianSession.status === GuardianSessionStatus.UNAVAILABLE}
  <ErrorState title={GuardianText.LOAD_FAILED_TITLE} message={GuardianText.LOAD_FAILED_MESSAGE} fullPage onretry={() => guardianSession.load()} />
{:else if guardianSession.status === GuardianSessionStatus.CLOSED}
  <GuardianShell>
    <GuardianClosedNotice message={guardianSession.closedMessage} onretry={() => guardianSession.load()} />
  </GuardianShell>
{:else if guardianSession.status === GuardianSessionStatus.LOADING || target}
  <FullPageLoader label={GuardianText.CHECKING} />
{:else}
  <GuardianShell email={guardianSession.me?.email} onsignout={guardianSession.me ? () => guardianSession.signOut() : undefined}>
    {@render children()}
  </GuardianShell>
{/if}
