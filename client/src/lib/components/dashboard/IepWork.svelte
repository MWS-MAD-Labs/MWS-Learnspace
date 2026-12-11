<script lang="ts">
  import { EmptyState, ErrorState, InlineLoader, Panel } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepWorkText } from "#lib/constants/copy.ts";
  import { iepWeeklyRoute } from "#lib/constants/routes.ts";
  import { PanelHeading } from "#lib/constants/ui.ts";
  import type { IepWorkState } from "#lib/stores/iep-work.svelte.ts";
  import { EVIDENCE_STATE_LABEL } from "#lib/utils/iep-evidence.ts";
  import { planMonthName } from "#lib/utils/iep.ts";

  let { work }: { work: IepWorkState } = $props();

  const count = $derived(work.data ? `${work.data.total} ${work.data.total === 1 ? IepWorkText.STUDENT_ONE : IepWorkText.STUDENT_MANY}` : undefined);
</script>

<Panel title={IepWorkText.TITLE} heading={PanelHeading.SECTION} meta={count} wide>
  {#if work.data}
    {#if work.data.items.length === 0}
      <EmptyState title={IepWorkText.EMPTY} />
    {:else}
      <p class="muted">{IepWorkText.INTRO}</p>
      <ul class="list" aria-label={IepWorkText.LIST_LABEL}>
        {#each work.data.items as item (item.plan.id)}
          <li class="row">
            <div class="who">
              <a class="name" href={iepWeeklyRoute(item.student.id)}>{item.student.full_name}</a>
              <span class="meta">{planMonthName(item.plan)} · {item.goal_count} {item.goal_count === 1 ? IepWorkText.GOALS_ONE : IepWorkText.GOALS_MANY} · {EVIDENCE_STATE_LABEL[item.state]}</span>
            </div>
            <a class="write" href={iepWeeklyRoute(item.student.id)} aria-label="{IepWorkText.WRITE_FOR} {item.student.full_name}" title={IepWorkText.WRITE}>{IepWorkText.WRITE_SHORT}</a>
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
</Panel>

<style lang="scss">
  .muted {
    margin: 0;
    color: var(--color-text-muted);
  }

  .list {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    min-height: 2.75rem;
    border-bottom: 1px solid var(--color-border-subtle);
  }

  .who {
    display: flex;
    flex-direction: column;
    min-width: 0;
    padding: 6px 0;
    line-height: 1.35;
  }

  .name {
    font-weight: 600;
  }

  .meta {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  .write {
    font-weight: 500;
    white-space: nowrap;
  }
</style>
