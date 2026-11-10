<script lang="ts">
  import { onMount } from "svelte";
  import GuardianSignInForm from "#lib/components/guardian/GuardianSignInForm.svelte";
  import { GuardianSignInState } from "#lib/stores/guardian-sign-in.svelte.ts";

  const state = new GuardianSignInState();

  onMount(() => {
    void state.loadPortal();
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
