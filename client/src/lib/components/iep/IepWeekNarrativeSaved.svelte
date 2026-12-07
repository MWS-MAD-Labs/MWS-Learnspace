<script lang="ts">
  import { ListPopover } from "#lib/components/ui/index.ts";
  import { IepWeekNarrativeText } from "#lib/constants/copy.ts";
  import type { NarrativeSavedRow } from "#lib/utils/iep-week-narrative.ts";
  import ClampedText from "./ClampedText.svelte";

  // The words written for the week, a block for each group, read whole.
  let { rows }: { rows: readonly NarrativeSavedRow[] } = $props();
  const text = (value: string | null) => (value && value.trim() !== "" ? value : IepWeekNarrativeText.NOTHING);
  const parts = (row: NarrativeSavedRow) => [
    { label: IepWeekNarrativeText.COL_OUTCOME, value: row.group.response_outcome },
    { label: IepWeekNarrativeText.COL_STRENGTHS, value: row.group.strengths },
    { label: IepWeekNarrativeText.COL_CHALLENGES, value: row.group.challenges },
    { label: IepWeekNarrativeText.COL_NOTE, value: row.group.special_note },
  ];
</script>

{#each rows as row (row.key)}
  <article class="block" aria-label={row.title}>
    <header>
      <h3>{row.title}</h3>
      <span class="count">
        {IepWeekNarrativeText.COL_STUDENTS}
        <ListPopover id="outcome-{row.key}" label={String(row.students.length)} dialogLabel="{IepWeekNarrativeText.STUDENTS_OF} {row.title}" groups={[{ items: row.students.map((name) => ({ label: name })) }]} />
      </span>
    </header>
    {#each parts(row) as part (part.label)}
      <section>
        <h4>{part.label}</h4>
        <ClampedText text={text(part.value)} lines={8} />
      </section>
    {/each}
    <section>
      <h4>{IepWeekNarrativeText.COL_HOME}</h4>
      {#if row.group.home_school_points.length > 0}
        <ul>
          {#each row.group.home_school_points as point, index (index)}<li>{point}</li>{/each}
        </ul>
      {:else}
        <p>{IepWeekNarrativeText.NOTHING}</p>
      {/if}
    </section>
  </article>
{/each}

<style lang="scss">
  .block {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    font-size: var(--text-sm);
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  h3 {
    margin: 0;
    font-size: var(--text-base);
  }

  h4 {
    margin: 0 0 var(--space-1);
    font-size: var(--text-sm);
    font-weight: 500;
  }

  .count {
    color: var(--color-text-muted);
  }

  section p,
  ul {
    margin: 0;
  }

  ul {
    padding-left: var(--space-5);
  }
</style>
