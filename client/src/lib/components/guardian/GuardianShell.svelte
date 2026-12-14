<script lang="ts">
  import type { Snippet } from "svelte";
  import { BrandLogo, Button } from "#lib/components/ui/index.ts";
  import { GuardianReadingText, GuardianText } from "#lib/constants/copy.ts";
  import { SCHOOL_LETTERHEAD, SCHOOL_LOGO_PATH } from "#lib/constants/school.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";

  type Props = { children: Snippet; email?: string; onsignout?: () => void };

  let { children, email, onsignout }: Props = $props();
</script>

<div class="shell">
  {#if email && onsignout}
    <!-- The bar of the portal: the school, the address signed in, and Sign Out; the school's address at the foot. -->
    <header class="bar">
      <div class="bar-inner">
        <span class="school">
          <img src={SCHOOL_LOGO_PATH} alt={SCHOOL_LETTERHEAD.NAME} width="40" height="40" />
          <span class="names"><strong>{SCHOOL_LETTERHEAD.NAME}</strong><span class="muted">{GuardianReadingText.PORTAL}</span></span>
        </span>
        <span class="account">
          <span class="muted email">{email}</span>
          <Button label={GuardianText.SIGN_OUT} variant={ButtonVariant.GHOST} onclick={onsignout} />
        </span>
      </div>
    </header>
    <main class="content">
      {@render children()}
      <footer class="foot">
        <span>{SCHOOL_LETTERHEAD.NAME} | {SCHOOL_LETTERHEAD.WEBSITE} | {SCHOOL_LETTERHEAD.ADDRESS_LINES.join(", ")}</span>
        <span>{GuardianText.SIGNED_IN_AS} {email}</span>
      </footer>
    </main>
  {:else}
    <!-- Before sign-in there is no bar: the name of the portal sits above the form. -->
    <main class="bare">
      <div class="logo"><BrandLogo label={GuardianText.BRAND} /></div>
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

  .logo {
    display: flex;
    justify-content: center;
  }

  .bar {
    border-bottom: 1px solid var(--color-border-subtle);
    background: var(--color-surface-card);
  }

  .bar-inner,
  .content {
    width: 100%;
    max-width: 70rem;
    margin: 0 auto;
    box-sizing: border-box;
  }

  .bar-inner {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-6);

    @include mobile {
      padding: var(--space-2) var(--space-4);
    }
  }

  .school,
  .account {
    display: flex;
    align-items: center;
    gap: var(--space-3);
  }

  .school img {
    display: block;
    width: 2.5rem;
    height: 2.5rem;
  }

  .names {
    display: flex;
    flex-direction: column;
    line-height: 1.3;
  }

  .muted {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  .email {
    @include mobile {
      display: none;
    }
  }

  .content {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
    padding: var(--space-6);

    @include mobile {
      padding: var(--space-5) var(--space-4);
    }
  }

  .foot {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: var(--space-2);
    margin-top: var(--space-4);
    padding-top: var(--space-4);
    border-top: 1px solid var(--color-border-subtle);
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    overflow-wrap: anywhere;
  }
</style>
