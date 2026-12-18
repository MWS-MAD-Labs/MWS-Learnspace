<script lang="ts">
  import { Trash2 } from "@lucide/svelte";
  import { AddButton, Button, IconButton, Select, Textarea } from "#lib/components/ui/index.ts";
  import { religionOptions } from "#lib/utils/class-narrative.ts";
  import { ClassNarrativeText, NarrativeReaderText, ObjectiveView } from "#lib/constants/class-narrative.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { ObjectiveGridState } from "#lib/stores/class-narrative-grid.svelte.ts";
  import { objectiveCode } from "#lib/utils/class-narrative-grid.ts";

  // The Objectives tab of a monthly subject: each objective on its own line with room for long text, added and removed here.
  let { grid, disabled }: { grid: ObjectiveGridState; disabled: boolean } = $props();

  const rowsFor = (text: string) => (text.length > 110 ? 3 : 2);
</script>

<section class="objective-list" aria-labelledby="objectives-{grid.subjectId}">
  <div class="title-row">
    <div class="titles">
      <h3 id="objectives-{grid.subjectId}">{ClassNarrativeText.OBJECTIVES}</h3>
      <p class="hint">{grid.objectives.length} {NarrativeReaderText.OF} {LIMITS.REPORT_OBJECTIVES_MAX} {ClassNarrativeText.AT_MOST} · {ClassNarrativeText.OBJECTIVES_HINT}</p>
    </div>
    {#if !disabled && grid.canAdd}<AddButton label={ClassNarrativeText.ADD_OBJECTIVE} onclick={() => grid.addObjective()} />{/if}
  </div>
  {#if grid.objectives.length === 0}
    <p class="muted">{ClassNarrativeText.NO_OBJECTIVES}</p>
  {:else}
    <ol class="list">
      {#each grid.objectives as row, col (row.id)}
        <li>
          <span class="code">{objectiveCode(col)}</span>
          {#if disabled}
            <p class="text">{row.text}</p>
          {:else}
            <Textarea id="objective-{grid.subjectId}-{row.id}" label="{ClassNarrativeText.OBJECTIVE} {objectiveCode(col)}" hideLabel placeholder={ClassNarrativeText.OBJECTIVE_PLACEHOLDER} maxlength={LIMITS.REPORT_OBJECTIVE_MAX} rows={rowsFor(row.text)} value={row.text} oninput={(value) => grid.setTextAt(col, value)} />
            {#if grid.notSet}
              <Select id="objective-religion-{grid.subjectId}-{row.id}" label="{ClassNarrativeText.OBJECTIVE_RELIGION} {objectiveCode(col)}" hideLabel options={religionOptions()} value={row.religion} onchange={(value) => grid.setObjectiveReligion(row.id, value)} />
            {/if}
            <IconButton label="{ClassNarrativeText.REMOVE_OBJECTIVE} {objectiveCode(col)}" icon={Trash2} variant={ButtonVariant.GHOST} onclick={() => void grid.removeAt(col)} />
          {/if}
        </li>
      {/each}
    </ol>
    {#if !disabled}
      <div class="note">
        <span>{ClassNarrativeText.REMOVE_NOTE}</span>
        <Button label={ClassNarrativeText.GO_TO_LEVELS} variant={ButtonVariant.LINK} onclick={() => grid.setView(ObjectiveView.LEVELS)} />
      </div>
    {/if}
  {/if}
</section>

<style lang="scss">
  .objective-list {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    padding: var(--space-5) var(--space-6) var(--space-6);
  }

  .title-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .titles {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  h3 {
    margin: 0;
    font-family: var(--font-body);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .hint,
  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  .list {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: grid;
    grid-template-columns: 2rem minmax(0, 1fr) 2.25rem;
    align-items: start;
    gap: var(--space-3);
  }

  .code {
    padding-top: var(--space-2);
    color: var(--color-primary);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .text {
    margin: 0;
    padding-top: var(--space-2);
    line-height: 1.55;
    overflow-wrap: anywhere;
    grid-column: span 2;
  }

  .note {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    box-sizing: border-box;
    padding: var(--space-3) var(--space-4);
    border-radius: var(--radius-md);
    background: var(--color-accent);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
