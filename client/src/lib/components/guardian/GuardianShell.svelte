<script lang="ts">
  import type { Snippet } from "svelte";
  import { Button } from "#lib/components/ui/index.ts";
  import { GuardianText } from "#lib/constants/copy.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";

  type Props = { children: Snippet; email?: string; onsignout?: () => void };

  let { children, email, onsignout }: Props = $props();
</script>

<div class="shell">
  {#if email && onsignout}
    <!-- No bar: the name of the portal and Sign Out are plain text on the page, and the address is at the foot. -->
    <main class="content">
      <div class="line">
        <p class="wordmark">{GuardianText.BRAND}</p>
        <Button label={GuardianText.SIGN_OUT} variant={ButtonVariant.GHOST} onclick={onsignout} />
      </div>
      {@render children()}
      <p class="foot">{GuardianText.SIGNED_IN_AS} {email}</p>
    </main>
  {:else}
    <!-- Before sign-in there is no bar: the name of the portal sits above the form. -->
    <main class="bare">
      <p class="wordmark">{GuardianText.BRAND}</p>
      {@render children()}
    </main>
  {/if}
</div>

<style lang="scss">
  .shell {
    min-height: 100vh;
    background: var(--color-surface-page);
  }

    .bare {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
    width: 100%;
    max-width: 24rem;
    margin: 0 auto;
    padding: 14vh var(--space-4) var(--space-8);
  }

  .wordmark {
    margin: 0;
    color: var(--color-primary);
    font-family: var(--font-heading);
    font-size: var(--text-lg);
    font-weight: 700;
    text-align: center;
  }

  .content {
    display: flex;
    flex-direction: column;
    gap: var(--space-5, var(--space-4));
    width: 100%;
    max-width: 48rem;
    margin: 0 auto;
    padding: var(--space-4);
  }

  .line .wordmark {
    text-align: left;
  }

  .line {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .foot {
    margin: var(--space-4) 0 0;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    text-align: center;
    overflow-wrap: anywhere;
  }
</style>
