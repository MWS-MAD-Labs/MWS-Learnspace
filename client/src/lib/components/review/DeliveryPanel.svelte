<script lang="ts">
  import { Badge, Button, Card } from "#lib/components/ui/index.ts";
  import { BadgeTone, ButtonSize, ButtonVariant } from "#lib/constants/ui.ts";
  import type { TrackStep } from "#lib/utils/delivery-track.ts";
  import DeliveryTrack from "./DeliveryTrack.svelte";

  // How a report reaches the guardians, in one card: where it stands, the button that sends it now, and the stops it goes through. The same card
  // for every report that is shared with the guardians; the words and the stops are the caller's.
  type Props = {
    id: string;
    title: string;
    badge: { label: string; tone: BadgeTone };
    // The one button, for the one who may send: Send Now, or Publish Again.
    action?: { label: string; run: () => void };
    steps: TrackStep[];
    trackCaption: string;
    resendLabel: string;
    onresend?: () => void;
    saving: boolean;
    // A line under the stops: what the guardians receive.
    note?: string;
    // A line that warns, such as a newer version that was not shared.
    warning?: string | null;
    // Inside a card that already has the title (a numbered section of a document): no card and no heading of its own.
    bare?: boolean;
  };

  let { id, title, badge, action, steps, trackCaption, resendLabel, onresend, saving, note, warning = null, bare = false }: Props = $props();
</script>

{#snippet content()}
  <section class="delivery" aria-labelledby={bare ? undefined : id} aria-label={bare ? title : undefined}>
    <header class="head">
      <div class="title">
        {#if !bare}<h2 {id}>{title}</h2>{/if}
        <Badge label={badge.label} tone={badge.tone} />
      </div>
      <div class="tools">
        {#if action}
          <Button label={action.label} variant={ButtonVariant.LINK} size={ButtonSize.COMPACT} loading={saving} onclick={action.run} />
        {/if}
      </div>
    </header>

    <DeliveryTrack {steps} caption={trackCaption} {resendLabel} {onresend} resending={saving} />

    {#if note}<p class="receive">{note}</p>{/if}
    {#if warning}<p class="warning" role="status">{warning}</p>{/if}
  </section>
{/snippet}

{#if bare}
  {@render content()}
{:else}
  <Card>{@render content()}</Card>
{/if}

<style lang="scss">
  .delivery {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .title,
  .tools {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
  }

  .tools {
    gap: var(--space-2);
  }

  h2,
  p {
    margin: 0;
  }

  h2 {
    font-size: var(--text-md);
  }

  .receive {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .warning {
    padding: var(--space-2) var(--space-3);
    border-radius: var(--radius-md);
    background: var(--color-surface-sunken);
    font-size: var(--text-sm);
  }
</style>
