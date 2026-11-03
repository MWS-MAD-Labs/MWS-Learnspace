<script lang="ts">
  import { AuthText, PageText } from "#lib/constants/copy.ts";
  import { session } from "#lib/stores/session.svelte.ts";
</script>

<section class="page">
  <h1>{PageText.DASHBOARD_TITLE}</h1>
  {#if session.user}
    <p>{AuthText.WELCOME}, {session.user.email}</p>
  {/if}
</section>

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);

    h1 {
      font-size: var(--text-2xl);
    }

    p {
      color: var(--color-text-muted);
    }
  }
</style>
