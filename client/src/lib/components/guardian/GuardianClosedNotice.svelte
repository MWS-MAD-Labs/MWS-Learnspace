<script lang="ts">
  import { Button, Card } from "#lib/components/ui/index.ts";
  import { GuardianText } from "#lib/constants/copy.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";

  // The portal is outside its hours: what the hours are, and a way to check again.
  let { message, onretry }: { message: string; onretry?: () => void } = $props();
</script>

<Card>
  <div class="closed" role="status">
    <h1>{GuardianText.CLOSED_TITLE}</h1>
    <p>{message}</p>
    {#if onretry}
      <div><Button label={GuardianText.TRY_AGAIN} variant={ButtonVariant.OUTLINE} onclick={onretry} /></div>
    {/if}
  </div>
</Card>

<style lang="scss">
  .closed {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  h1 {
    margin: 0;
    font-size: var(--text-lg);
  }

  p {
    margin: 0;
    color: var(--color-text-muted);
    overflow-wrap: anywhere;
  }
</style>
