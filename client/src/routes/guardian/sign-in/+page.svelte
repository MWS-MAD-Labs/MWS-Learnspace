<script lang="ts">
  import { onMount } from "svelte";
  import { replaceState } from "$app/navigation";
  import { page } from "$app/state";
  import GuardianSignInForm from "#lib/components/guardian/GuardianSignInForm.svelte";
  import { GuardianSignInState } from "#lib/stores/guardian-sign-in.svelte.ts";
  import { linkTokenOf, withoutLinkToken } from "#lib/utils/guardian.ts";

  const state = new GuardianSignInState();

  onMount(() => {
    const token = linkTokenOf(page.url.href);
    const clean = withoutLinkToken(page.url.href);
    if (clean) replaceState(clean, page.state);
    if (token) void state.useLink(token);
    else void state.loadPortal();
    return () => state.destroy();
  });
</script>

<section class="page">
  <GuardianSignInForm {state} />
</section>

<style lang="scss">
  .page {
    max-width: 28rem;
    margin: var(--space-8) auto 0;
  }
</style>
