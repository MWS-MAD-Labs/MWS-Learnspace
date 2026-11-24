<script lang="ts">
  import { Badge, EmptyState, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepWorkText } from "#lib/constants/copy.ts";
  import { iepEvidenceRoute } from "#lib/constants/routes.ts";
  import type { IepWorkState } from "#lib/stores/iep-work.svelte.ts";
  import { EVIDENCE_STATE_LABEL, EVIDENCE_STATE_TONE } from "#lib/utils/iep-evidence.ts";
  import { planMonthName } from "#lib/utils/iep.ts";

  let { work }: { work: IepWorkState } = $props();
</script>

<section class="work" aria-labelledby="iep-work-title">
  <div class="head">
    <h2 id="iep-work-title">{IepWorkText.TITLE}</h2>
  </div>

  {#if work.data}
    {#if work.data.items.length === 0}
      <EmptyState title={IepWorkText.EMPTY} />
    {:else}
      <p class="intro">{IepWorkText.INTRO}</p>
      <ul class="list" aria-label={IepWorkText.LIST_LABEL}>
        {#each work.data.items as item (item.plan.id)}
          <li class="row">
            <div class="who">
              <a class="name" href={iepEvidenceRoute(item.student.id)}>{item.student.full_name}</a>
              <span class="muted">{planMonthName(item.plan)}, {item.goal_count} {item.goal_count === 1 ? IepWorkText.GOALS_ONE : IepWorkText.GOALS_MANY}</span>
            </div>
            <Badge label={EVIDENCE_STATE_LABEL[item.state]} tone={EVIDENCE_STATE_TONE[item.state]} />
            <a class="write" href={iepEvidenceRoute(item.student.id)}>{IepWorkText.WRITE}</a>
          </li>
        {/each}
      </ul>
      {#if work.hidden > 0}
        <p class="muted">{work.hidden} {IepWorkText.MORE}</p>
      {/if}
    {/if}
  {:else if work.status === LoadStatus.LOADING}
    <InlineLoader label={IepWorkText.LOADING} />
  {:else}
    <ErrorState title={IepWorkText.FAILED_TITLE} onretry={() => work.reload()} />
  {/if}
</section>

<style lang="scss">
  .work {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  h2 {
    margin: 0;
    font-size: var(--text-lg);
  }

  .intro,
  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .list {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
  }

  .who {
    display: flex;
    flex: 1 1 12rem;
    flex-direction: column;
    gap: var(--space-1);
    min-width: 0;
  }

  .name {
    color: var(--color-text);
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .write {
    color: var(--color-text);
    font-weight: 500;
    text-decoration: underline;
    text-underline-offset: 2px;
  }
</style>
