<script lang="ts">
  import type { Snippet } from "svelte";
  import { Button, FullPageLoader, StatusScreen } from "#lib/components/ui/index.ts";
  import { SessionStatus } from "#lib/constants/auth.ts";
  import { AuthText, ButtonLabel } from "#lib/constants/copy.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { goToHub } from "#lib/utils/sso.ts";

  let { children }: { children: Snippet } = $props();

  $effect(() => {
    session.load();
    return () => session.stop();
  });
</script>

{#if session.status === SessionStatus.AUTHENTICATED}
  {@render children()}
{:else if session.status === SessionStatus.DENIED}
  <StatusScreen title={AuthText.DENIED_TITLE} message={AuthText.DENIED_MESSAGE}>
    {#snippet action()}
      <Button label={ButtonLabel.BACK_TO_HUB} onclick={() => goToHub()} />
    {/snippet}
  </StatusScreen>
{:else if session.status === SessionStatus.UNAVAILABLE}
  <StatusScreen title={AuthText.UNAVAILABLE_TITLE} message={AuthText.UNAVAILABLE_MESSAGE}>
    {#snippet action()}
      <Button label={ButtonLabel.TRY_AGAIN} onclick={() => session.retry()} />
    {/snippet}
  </StatusScreen>
{:else}
  <FullPageLoader
    label={session.status === SessionStatus.REDIRECTING ? AuthText.SIGNING_IN : AuthText.CHECKING}
  />
{/if}
