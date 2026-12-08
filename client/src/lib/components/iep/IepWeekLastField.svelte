<script lang="ts">
  import { ErrorState, EmptyState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepWeekNarrativeText } from "#lib/constants/copy.ts";
  import type { NarrativeFieldKey, NarrativeSavedRow } from "#lib/utils/iep-week-narrative.ts";

  // What last week said in one box, under the box being written; only read. The group written is shown alone when last week had it.
  let { rows, status, field, label, groupKey }: { rows: readonly NarrativeSavedRow[]; status: LoadStatus; field: NarrativeFieldKey; label: string; groupKey: string } = $props();
  const NOTHING = IepWeekNarrativeText.NOTHING;
  const shown = $derived(rows.some((row) => row.key === groupKey) ? rows.filter((row) => row.key === groupKey) : rows);
  const textOf = (row: NarrativeSavedRow): string[] => {
    const group = row.group;
    if (field === "home") return group.home_school_points;
    const value = field === "outcome" ? group.response_outcome : field === "strengths" ? group.strengths : field === "challenges" ? group.challenges : field === "note" ? (group.special_note ?? "") : "";
    return value.trim() === "" ? [] : [value];
  };
</script>

<div class="last" role="group" aria-label="{IepWeekNarrativeText.LAST_WEEK_OF} {label}">
  {#if status === LoadStatus.LOADING}
    <InlineLoader label={IepWeekNarrativeText.LOADING} />
  {:else if status !== LoadStatus.OK}
    <ErrorState title={IepWeekNarrativeText.FAILED} />
  {:else if shown.length === 0}
    <EmptyState title={IepWeekNarrativeText.LAST_WEEK_NONE} />
  {:else}
    {#each shown as row (row.key)}
      {@const lines = textOf(row)}
      <section>
        <h4>{IepWeekNarrativeText.LAST_WEEK} · {row.title} <span class="count">{row.students.length}</span></h4>
        {#if lines.length === 0}
          <p>{NOTHING}</p>
        {:else}
          {#each lines as line, index (index)}<p>{line}</p>{/each}
        {/if}
      </section>
    {/each}
  {/if}
</div>

<style lang="scss">
  .last {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-3);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-muted);
    font-size: var(--text-sm);
  }

  h4 {
    margin: 0 0 var(--space-1);
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 600;
  }

  .count {
    font-weight: 400;
  }

  p {
    margin: 0 0 var(--space-1);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
</style>
