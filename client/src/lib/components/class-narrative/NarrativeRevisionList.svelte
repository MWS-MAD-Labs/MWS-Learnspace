<script lang="ts">
  import { Badge, Button, Dialog } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText, NarrativeRevisionStatus, REVISION_STATUS_LABEL } from "#lib/constants/class-narrative.ts";
  import { BadgeTone, ButtonSize, ButtonVariant } from "#lib/constants/ui.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { revisionRequestsOf } from "#lib/utils/class-narrative.ts";

  // The points of every revision request, one card each with its own words, grouped by request. Long text is cut short; a click opens it whole.
  // `bare`: inside a tab of its own, without the heading and the rule above.
  let { state: narrativeState, bare = false }: { state: ClassNarrativeState; bare?: boolean } = $props();

  // A point on another teacher's section is listed apart, named with its writers, as information.
  const rounds = $derived(
    revisionRequestsOf(narrativeState.reviews, narrativeState.narrative?.subjects ?? [], narrativeState.narrative?.events ?? [], {
      sections: narrativeState.narrative?.sections ?? [],
      mine: (target) => narrativeState.revisionMine(target),
      students: narrativeState.students,
    }),
  );
  type Point = (typeof rounds)[number]["points"][number];
  const othersOf = (round: (typeof rounds)[number]) => round.points.filter((point) => !point.mine);
  let opened = $state<Point | null>(null);
  const TONE: Record<NarrativeRevisionStatus, BadgeTone> = { [NarrativeRevisionStatus.OPEN]: BadgeTone.WARNING, [NarrativeRevisionStatus.RESOLVED]: BadgeTone.SUCCESS, [NarrativeRevisionStatus.UNCLEAR]: BadgeTone.INFO, [NarrativeRevisionStatus.REPLIED]: BadgeTone.INFO, [NarrativeRevisionStatus.CLOSED]: BadgeTone.NEUTRAL };
  // The editor answers an unclear point: Reply makes a new point on the same words for the next revision, Close keeps the words as they are.
  const canAnswer = (point: Point) => narrativeState.narrative?.can_decide === true && point.status === NarrativeRevisionStatus.UNCLEAR;
  const answerOf = (point: Point) =>
    point.closed ? `${ClassNarrativeText.CLOSED_BY}${point.closed.by ? ` · ${point.closed.by}` : ""}` : point.repliedIn !== null ? `${ClassNarrativeText.REPLIED_IN} ${ClassNarrativeText.REVISION_NUMBER} ${point.repliedIn}` : "";
</script>

{#if rounds.length > 0}
  <section class="revisions" class:bare aria-labelledby={bare ? undefined : "narrative-revisions"} aria-label={bare ? ClassNarrativeText.TARGETED_REVISIONS : undefined}>
    {#if !bare}<h3 id="narrative-revisions">{ClassNarrativeText.TARGETED_REVISIONS}</h3>{/if}
    <div class="requests">
    {#each rounds as round (round.key)}
      <div class="round">
        <p class="round-title">{ClassNarrativeText.REVISION_NUMBER} {round.round} · <span class="when">{round.when}</span></p>
        {#each round.points.filter((point) => point.mine) as point (point.key)}
          <div class="point">
            <button type="button" class="open" onclick={() => (opened = point)}>
              <span class="head"><strong>{point.label}</strong><Badge label={REVISION_STATUS_LABEL[point.status]} tone={TONE[point.status]} compact /></span>
              {#if point.quote}<q class="quote">{point.quote}</q>{/if}
              <span class="who">{ClassNarrativeText.EDITOR_ASKED}</span>
              <span class="comment">{point.comment}</span>
              {#if point.question}
                <span class="who">{ClassNarrativeText.WRITER_ASKED}{point.question.by ? ` · ${point.question.by}` : ""}</span>
                <span class="comment asked">{point.question.text}</span>
              {/if}
            </button>
            {#if answerOf(point)}<span class="who">{answerOf(point)}</span>{/if}
            {#if canAnswer(point)}
              {#if narrativeState.repliedTo(point.reviewId, point.index)}
                <span class="who answer">{ClassNarrativeText.REPLY_SAVED}</span>
              {:else}
                <div class="answer">
                  <Button label={ClassNarrativeText.CLOSE_POINT} title="{ClassNarrativeText.CLOSE_POINT_TO} {point.label}" variant={ButtonVariant.LINK} size={ButtonSize.COMPACT} disabled={narrativeState.working} onclick={() => void narrativeState.closeUnclear(point.reviewId, point.index)} />
                  <Button label={ClassNarrativeText.REPLY} title="{ClassNarrativeText.REPLY_TO} {point.label}" variant={ButtonVariant.LINK} size={ButtonSize.COMPACT} onclick={() => narrativeState.replyToUnclear(point.target, point.reviewId, point.index)} />
                </div>
              {/if}
            {/if}
          </div>
        {/each}
        {#if othersOf(round).length > 0}
          <div class="others">
            <p class="others-title">{ClassNarrativeText.OTHER_SECTIONS}</p>
            <p class="others-hint">{ClassNarrativeText.OTHER_SECTIONS_HINT}</p>
            {#each othersOf(round) as point (point.key)}
              <div class="other">
                <span class="head"><span>{point.writers.length > 0 ? `${point.label} · ${point.writers.join(", ")}` : point.label}</span><Badge label={REVISION_STATUS_LABEL[point.status]} tone={BadgeTone.NEUTRAL} compact /></span>
              </div>
            {/each}
          </div>
        {/if}
      </div>
    {/each}
    </div>
  </section>
{/if}

<Dialog id="narrative-revision-point" title={opened?.label ?? ""} open={opened !== null} onclose={() => (opened = null)}>
  {#if opened}
    <div class="full">
      {#if opened.quote}
        <div><p class="label">{ClassNarrativeText.REVISION_QUOTE}</p><p class="text">{opened.quote}</p></div>
      {/if}
      <div><p class="label">{ClassNarrativeText.EDITOR_ASKED} · {ClassNarrativeText.REVISION_COMMENT}</p><p class="text">{opened.comment}</p></div>
      {#if opened.question}
        <div><p class="label">{ClassNarrativeText.WRITER_ASKED}{opened.question.by ? ` · ${opened.question.by}` : ""}</p><p class="text">{opened.question.text}</p></div>
      {/if}
      {#if answerOf(opened)}<p class="label">{answerOf(opened)}</p>{/if}
    </div>
  {/if}
</Dialog>

<style lang="scss">
  .revisions {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding-top: var(--space-4);
    border-top: 1px solid var(--color-border-subtle);

    &.bare {
      padding-top: 0;
      border-top: 0;
    }
  }

  h3 {
    margin: 0;
    font-family: var(--font-body);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .requests {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .round {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  // Another teacher's section under revision: named, muted, nothing to act on.
  .others {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    padding: var(--space-2) var(--space-3);
    border: 1px dashed var(--color-border-subtle);
    border-radius: var(--radius-sm);
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  .others-title {
    margin: 0;
    font-weight: 600;
  }

  .others-hint {
    margin: 0;
  }

  .other .head {
    font-size: var(--text-xs);
  }

  .round-title {
    margin: 0;
    font-size: var(--text-xs);
    font-weight: 600;
  }

  .when {
    color: var(--color-text-muted);
    font-weight: 400;
    font-variant-numeric: tabular-nums;
  }

  .point {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-2);
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--color-border-subtle);
    border-left: 3px solid var(--color-danger);
    border-radius: var(--radius-sm);
    background: var(--color-surface-card);
  }

  .open {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    width: 100%;
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-sm);
    text-align: left;
    cursor: pointer;

    &:hover strong {
      text-decoration: underline;
    }

    &:focus-visible {
      @include focus-ring;
    }
  }

  // The answer sits at the right of the card: Close, then Reply.
  .answer {
    display: flex;
    align-self: flex-end;
    gap: var(--space-2);
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
  }

  .who {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 600;
  }

  .asked {
    padding-left: var(--space-2);
    border-left: 2px solid var(--color-info);
  }


  .quote,
  .comment {
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    overflow-wrap: anywhere;
  }

  .quote {
    -webkit-line-clamp: 3;
    line-clamp: 3;
    color: var(--color-danger);
  }

  .comment {
    -webkit-line-clamp: 2;
    line-clamp: 2;
    color: var(--color-text-muted);
  }

  .full {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .label {
    margin: 0 0 var(--space-1);
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 600;
  }

  .text {
    margin: 0;
    font-size: var(--text-sm);
    line-height: 1.7;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
</style>
