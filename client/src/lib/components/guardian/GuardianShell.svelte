<script lang="ts">
  import type { Snippet } from "svelte";
  import { Button } from "#lib/components/ui/index.ts";
  import { GuardianText } from "#lib/constants/copy.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";

  type Props = { children: Snippet; email?: string; onsignout?: () => void };

  let { children, email, onsignout }: Props = $props();
</script>

<div class="shell">
  <header class="top">
    <div class="brand">
      <strong>{GuardianText.BRAND}</strong>
      <span>{GuardianText.PORTAL}</span>
    </div>
    {#if email && onsignout}
      <div class="who">
        <span class="email">{email}</span>
        <Button label={GuardianText.SIGN_OUT} variant={ButtonVariant.OUTLINE} onclick={onsignout} />
      </div>
    {/if}
  </header>
  <main class="content">{@render children()}</main>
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

  .content {
    width: 100%;
    max-width: 48rem;
    margin: 0 auto;
    padding: var(--space-4);
  }
</style>
