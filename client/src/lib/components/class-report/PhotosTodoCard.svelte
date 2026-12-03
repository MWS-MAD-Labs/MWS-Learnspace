<script lang="ts">
  import { Badge, ListPopover } from "#lib/components/ui/index.ts";
  import { PhotosTodoText } from "#lib/constants/class-report.ts";
  import { BadgeTone } from "#lib/constants/ui.ts";
  import { photosLeft, type PhotoTodo } from "#lib/utils/photos-todo.ts";

  // What photos of the students are still to add, by the person who adds them: each kind says how many students have it and opens the list of the others.
  let { rows, idPrefix }: { rows: readonly PhotoTodo[]; idPrefix: string } = $props();
</script>

{#if rows.length > 0}
  <p class="muted">{photosLeft(rows) === 0 ? PhotosTodoText.ALL_DONE : PhotosTodoText.NOTE}</p>
  <ul class="rows">
    {#each rows as row (row.key)}
      <li class="row">
        <span class="label">{row.label}</span>
        <span class="muted">{row.have} {PhotosTodoText.OF} {row.total} {PhotosTodoText.STUDENTS}</span>
        {#if row.missing.length === 0}
          <Badge label={PhotosTodoText.ALL_DONE} tone={BadgeTone.SUCCESS} />
        {:else}
          <ListPopover id="{idPrefix}-{row.key}" label="{row.missing.length} {PhotosTodoText.MISSING}" dialogLabel="{row.label}: {PhotosTodoText.MISSING}" groups={[{ items: row.missing.map((student) => ({ label: student.name })) }]} />
        {/if}
      </li>
    {/each}
  </ul>
{/if}

<style lang="scss">
  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .rows {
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
  }

  .label {
    min-width: 12rem;
    font-weight: 600;
  }
</style>
