<script lang="ts">
  import { Flag } from "@lucide/svelte";
  import { Badge, Button, IconButton, Textarea } from "#lib/components/ui/index.ts";
  import { IepRevisionText } from "#lib/constants/copy.ts";
  import type { IepRevisionTarget } from "#lib/constants/iep.ts";
  import { BadgeTone, ButtonSize, ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import { useRevision } from "#lib/utils/iep-revision-context.ts";

  // What is said about one field in a revision (not a div: the sections of the week style the divs under their reads). For the coordinator looking at the week as a review: a flag to ask for the field to be put right,
  // and the box for what to change. For the teacher of a week that was asked to be revised: the words of the coordinator under the field, and
  // the way to mark it fixed. Nothing for anyone else, or for a field nobody flagged.
  let { target, refId = null, label }: { target: IepRevisionTarget; refId?: string | null; label: string } = $props();

  const revision = useRevision();
  const draft = $derived(revision?.draft?.active ? revision.draft : null);
  const ws = $derived(revision?.ws ?? null);
  const item = $derived(ws?.revisionOf(target, refId) ?? null);
  const flagged = $derived(draft?.has(target, refId) ?? false);
  const fieldId = $derived(`revision-${target}-${refId ?? "week"}`);
</script>

{#if draft}
  <aside class="mark">
    {#if flagged}
      <section class="flagged">
        <Textarea id={fieldId} label="{IepRevisionText.COMMENT_LABEL}: {label}" rows={3} maxlength={draft.maxComment} value={draft.commentOf(target, refId)} oninput={(value) => draft.setComment(target, refId, value)} />
        <Button label={IepRevisionText.UNFLAG} variant={ButtonVariant.GHOST} size={ButtonSize.COMPACT} onclick={() => draft.unflag(target, refId)} />
      </section>
    {:else}
      <IconButton label="{IepRevisionText.FLAG}: {label}" icon={Flag} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => draft.flag(target, refId)} />
    {/if}
  </aside>
{:else if item}
  <aside class="callout" class:fixed={item.resolved} role="note" aria-label="{IepRevisionText.CALLOUT}: {label}">
    <p class="head"><Flag size={14} aria-hidden="true" /> <span>{IepRevisionText.CALLOUT}</span> {#if item.resolved}<Badge label={IepRevisionText.FIXED} tone={BadgeTone.SUCCESS} dot={false} />{/if}</p>
    <p class="text">{item.comment}</p>
    {#if ws?.open}
      <span class="act"><Button label={item.resolved ? IepRevisionText.UNDO : IepRevisionText.MARK_FIXED} variant={ButtonVariant.OUTLINE} size={ButtonSize.COMPACT} disabled={ws.saving} onclick={() => ws.markFixed(item, !item.resolved)} /></span>
    {/if}
  </aside>
{/if}

<style lang="scss">
  .mark {
    display: flex;
    justify-content: flex-end;
    width: 100%;
  }

  .flagged {
    display: flex;
    flex: 1 1 auto;
    width: 100%;
    min-width: 0;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-3);
    border: 1px solid var(--color-primary);
    border-radius: var(--radius-md);
    background: var(--color-primary-soft);
  }

  .callout {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    padding: var(--space-3);
    border-inline-start: 4px solid var(--color-primary);
    border-radius: var(--radius-md);
    background: var(--color-primary-soft);
    font-size: var(--text-sm);

    &.fixed {
      border-inline-start-color: var(--color-success);
      background: var(--color-surface-sunken);
    }
  }

  .head {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    margin: 0;
    color: var(--color-primary);
    font-weight: 600;
  }

  .text {
    margin: 0;
    color: var(--color-text);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .act {
    align-self: flex-start;
  }
</style>
