<script lang="ts">
  import { IepWeekNarrativeText } from "#lib/constants/copy.ts";
  import type { NarrativeFieldKey, NarrativeSavedRow } from "#lib/utils/iep-week-narrative.ts";

  // What last week said in one box, a group at a time; only read.
  let { rows, field }: { rows: readonly NarrativeSavedRow[]; field: NarrativeFieldKey } = $props();
  const NOTHING = IepWeekNarrativeText.NOTHING;
  const textOf = (row: NarrativeSavedRow): string[] => {
    const group = row.group;
    if (field === "home") return group.home_school_points;
    const value = field === "outcome" ? group.response_outcome : field === "strengths" ? group.strengths : field === "challenges" ? group.challenges : field === "note" ? (group.special_note ?? "") : "";
    return value.trim() === "" ? [] : [value];
  };
</script>

<div class="list">
  {#each rows as row (row.key)}
    {@const lines = textOf(row)}
    <section>
      <h3>{row.title} <span class="count">{row.students.length}</span></h3>
      {#if lines.length === 0}
        <p>{NOTHING}</p>
      {:else}
        {#each lines as line, index (index)}<p>{line}</p>{/each}
      {/if}
    </section>
  {/each}
</div>

<style lang="scss">
  .list {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  h3 {
    margin: 0 0 var(--space-1);
    font-size: var(--text-base);
  }

  .count {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    font-weight: 400;
  }

  p {
    margin: 0 0 var(--space-1);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
</style>
