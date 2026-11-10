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
    <header class="top">
      <div class="brand">
        <strong>{GuardianText.BRAND}</strong>
        <span>{GuardianText.PORTAL}</span>
      </div>
      <div class="who">
        <span class="email">{email}</span>
        <Button label={GuardianText.SIGN_OUT} variant={ButtonVariant.OUTLINE} onclick={onsignout} />
      </div>
    </header>
    <main class="content">{@render children()}</main>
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

  .top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-4);
    border-bottom: 1px solid var(--color-border-subtle);
    background: var(--color-surface-card);
  }

  .brand {
    display: flex;
    align-items: baseline;
    gap: var(--space-2);
  }

  .brand span,
  .email {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .who {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    min-width: 0;
  }

  .email {
    overflow: hidden;
    text-overflow: ellipsis;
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
    width: 100%;
    max-width: 48rem;
    margin: 0 auto;
    padding: var(--space-4);
  }
</style>
