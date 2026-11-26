<script lang="ts">
  import { Badge } from "#lib/components/ui/index.ts";
  import { IepReportText, IepRevisionText } from "#lib/constants/copy.ts";
  import { BadgeTone } from "#lib/constants/ui.ts";
  import { revisionFieldLabel } from "#lib/utils/iep-revision.ts";
  import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
  import { DECISION_LABEL, trailMoment } from "#lib/utils/iep-report.ts";
  import IepPersonTag from "./IepPersonTag.svelte";
  import { formatSchoolDateTime } from "#lib/utils/school-date.ts";
  import type { IepReport } from "#lib/validation/iep-report.ts";

  // The title is left out where a numbered section already says it.
  let { reviews, titled = true }: { reviews: IepReport["reviews"]; titled?: boolean } = $props();
</script>

<section class="trail" aria-labelledby={titled ? "report-trail" : undefined}>
  {#if titled}<h2 id="report-trail">{IepReportText.REVIEW_TRAIL}</h2>{/if}
  {#if reviews.length === 0}
    <p class="muted">{IepReportText.NO_REVIEWS}</p>
  {:else}
    <ol>
      {#each reviews as review (review.id)}
        <li>
          <p class="line" title={formatSchoolDateTime(review.created_at, SCHOOL_TIME_ZONE)}>
            <span class="decision">{DECISION_LABEL[review.decision]}</span>
            <IepPersonTag person={review.actor} />
            <span class="when">{trailMoment(review.created_at, review.report_version)}</span>
          </p>
          {#if review.comment}<p class="comment">{review.comment}</p>{/if}
          {#if review.items.length > 0}
            <ul class="items" aria-label={IepRevisionText.CALLOUT}>
              {#each review.items as item (item.id)}
                <li>
                  <span class="field">{revisionFieldLabel(item)}</span>
                  <span class="words">{item.comment}</span>
                  <Badge label={item.resolved ? IepRevisionText.FIXED : IepRevisionText.OPEN} tone={item.resolved ? BadgeTone.SUCCESS : BadgeTone.WARNING} dot={false} />
                </li>
              {/each}
            </ul>
          {/if}
        </li>
      {/each}
    </ol>
  {/if}
</section>

<style lang="scss">
  .items {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: var(--space-2) 0 0;
    padding: 0;
    list-style: none;
    font-size: var(--text-sm);

    li {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: var(--space-2);
    }

    .field {
      font-weight: 600;
    }

    .words {
      flex: 1 1 12rem;
      color: var(--color-text-muted);
      overflow-wrap: anywhere;
    }
  }

  .trail {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  h2 {
    margin: 0;
    font-size: var(--text-lg);
  }

  ol {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    padding-left: var(--space-3);
    border-left: 2px solid var(--color-border);
  }

  .line,
  .comment {
    margin: 0;
    color: var(--color-text);
    font-size: var(--text-sm);
    overflow-wrap: anywhere;
  }

  .line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2) var(--space-3);
  }

  .decision {
    color: var(--color-primary);
    font-weight: 600;
  }

  .when {
    color: var(--color-text-muted);
  }

  .comment {
    white-space: pre-line;
  }

  .muted {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
