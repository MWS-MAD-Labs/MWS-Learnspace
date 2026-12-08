<script lang="ts">
  import { Eye } from "@lucide/svelte";
  import type { Snippet } from "svelte";
  import { Badge, Button, IconButton } from "#lib/components/ui/index.ts";
  import { ButtonSize, ButtonVariant, IconButtonSize, type BadgeTone } from "#lib/constants/ui.ts";

  // What is done with a report that goes through review, at the top of its page where the one who decides looks first: where it stands, the way to
  // look at it, and Approve or Request Revision for the one who may decide. Any report with this review (the IEP, the monthly report of a class) uses it.
  // `view` replaces the eye where looking has more than one way (a menu). `sendHosted` is true while Send is at the right of the row of tabs, so
  // it is not drawn twice.
  type Labels = { region: string; view: string; revise: string; approve: string; send: string };
  type Props = {
    labels: Labels;
    status: { label: string; tone: BadgeTone };
    onview?: () => void;
    view?: Snippet;
    canReview: boolean;
    canSubmit?: boolean;
    saving: boolean;
    onapprove: () => void;
    onrevise: () => void;
    onsend?: () => void;
    sendHosted?: boolean;
  };

  let { labels, status, onview, view, canReview, canSubmit = false, saving, onapprove, onrevise, onsend, sendHosted = false }: Props = $props();
</script>

<div class="review" aria-label={labels.region}>
  <Badge label={status.label} tone={status.tone} />
  {#if view}
    {@render view()}
  {:else if onview}
    <IconButton label={labels.view} icon={Eye} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={onview} />
  {/if}
  {#if canReview}
    <Button label={labels.revise} variant={ButtonVariant.OUTLINE} size={ButtonSize.COMPACT} disabled={saving} onclick={onrevise} />
    <Button label={labels.approve} size={ButtonSize.COMPACT} loading={saving} onclick={onapprove} />
  {/if}
  {#if canSubmit && !sendHosted && onsend}
    <Button label={labels.send} variant={ButtonVariant.LINK} size={ButtonSize.COMPACT} loading={saving} onclick={onsend} />
  {/if}
</div>

<style lang="scss">
  .review {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: var(--space-2);
  }
</style>
