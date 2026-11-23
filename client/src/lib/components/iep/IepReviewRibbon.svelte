<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { Button } from "#lib/components/ui/index.ts";
  import { IepReviewText, IepText } from "#lib/constants/copy.ts";
  import { Route } from "#lib/constants/routes.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { IepDesignState } from "#lib/stores/iep-design.svelte.ts";
  import { IepReviewState } from "#lib/stores/iep-review.svelte.ts";
  import { reviewHref } from "#lib/utils/iep.ts";

  let { student }: { student: IepDesignState } = $props();

  // svelte-ignore state_referenced_locally
  const review = new IepReviewState(student);

  onMount(() => {
    void review.load();
  });

  async function mark() {
    const next = await review.markReady();
    if (next === false) return;
    await goto(next ? reviewHref(next) : Route.IEP);
  }
</script>

{#if review.visible}
  <section class="ribbon" aria-label={IepReviewText.LABEL}>
    <div class="where">
      <a class="back" href={Route.IEP}>{IepReviewText.BACK}</a>
      <p class="count" aria-live="polite">
        {#if review.position > 0}{IepReviewText.REVIEWING} {review.position} {IepReviewText.OF} {review.total} {IepReviewText.WAITING}{:else}{IepReviewText.NOT_WAITING}{/if}
      </p>
    </div>
    <div class="actions">
      <Button label={IepText.MARK_READY} loading={review.marking} disabled={!review.canMark} onclick={mark} />
      <Button label={IepReviewText.ADD_NOTE} variant={ButtonVariant.OUTLINE} onclick={() => student.openNote(null)} />
      {#if review.next}
        <Button label={IepReviewText.NEXT} variant={ButtonVariant.OUTLINE} onclick={() => review.next && goto(reviewHref(review.next))} />
      {/if}
    </div>
  </section>
{/if}

<style lang="scss">
  .ribbon {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-inline-start: 4px solid var(--color-primary);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    font-size: var(--text-sm);
  }

  .where {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-4);
  }

  .back {
    color: var(--color-primary);
    font-weight: 600;
    text-decoration: none;

    &:hover,
    &:focus-visible {
      text-decoration: underline;
      text-underline-offset: 2px;
    }
  }

  .count {
    margin: 0;
    color: var(--color-primary);
    font-weight: 600;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }
</style>
