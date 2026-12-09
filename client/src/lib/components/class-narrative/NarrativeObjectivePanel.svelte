<script lang="ts">
  import { Trash2 } from "@lucide/svelte";
  import { ActionsMenu, Button, SegmentedControl, Textarea } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText, NARRATIVE_DONE_TEXT, NARRATIVE_LEVELS, NOT_ASSESSED, type NarrativeDoneProblem } from "#lib/constants/class-narrative.ts";
  import type { ReportScale } from "#lib/constants/class-report.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { ObjectiveGridState } from "#lib/stores/class-narrative-grid.svelte.ts";
  import { CELL_LEVELS, cellLabel, objectiveCode } from "#lib/utils/class-narrative-grid.ts";
  import { levelName, withoutLevel } from "#lib/utils/class-narrative.ts";

  // Beside the grid: the level of the chosen cell, the text of the chosen objective, the students it still lacks, and what is missing before Done.
  let { grid, scale, disabled, missing }: { grid: ObjectiveGridState; scale: ReportScale | null; disabled: boolean; missing: readonly NarrativeDoneProblem[] } = $props();

  const code = $derived(objectiveCode(grid.cell.col));
  const lacking = $derived(grid.objective ? withoutLevel(grid.objective, grid.students) : []);
  const level = $derived(grid.levelAt(grid.cell.row, grid.cell.col));
  const options = $derived(CELL_LEVELS.map((value) => ({ value: String(value), label: cellLabel(value, scale, ClassNarrativeText.NOT_ASSESSED, "") })));
</script>

<aside class="panel" aria-label="{ClassNarrativeText.SELECTED_OBJECTIVE} {code}">
  {#if grid.objective}
    {#if grid.student && !disabled}
      <SegmentedControl
        id="narrative-cell-level"
        legend="{ClassNarrativeText.LEVEL_OF} {grid.student.full_name}, {code}"
        hideLegend={false}
        {options}
        value={level === undefined ? undefined : String(level)}
        onchange={(value) => grid.setLevel(Number(value))}
      />
    {/if}
    <Textarea id="narrative-objective-text" label="{ClassNarrativeText.OBJECTIVE} {code}" rows={4} maxlength={LIMITS.REPORT_OBJECTIVE_MAX} {disabled} value={grid.objective.text} oninput={(value) => grid.setText(value)} />
    {#if lacking.length > 0}
      <div class="block">
        <p class="title">{lacking.length} {ClassNarrativeText.WITHOUT_LEVEL}</p>
        <p class="muted">{lacking.map((student) => student.full_name).join(", ")}</p>
        {#if !disabled}
          <ActionsMenu
            id="narrative-objective-fill"
            label="{ClassNarrativeText.FILL_THE_REST} {code}"
            items={[...NARRATIVE_LEVELS, NOT_ASSESSED].map((value) => ({ label: `${ClassNarrativeText.FILL_WITH} ${value === NOT_ASSESSED ? ClassNarrativeText.NOT_ASSESSED : levelName(scale, value)}`, action: () => grid.fill(value) }))}
          />
        {/if}
      </div>
    {/if}
    {#if !disabled}
      <Button label={ClassNarrativeText.REMOVE_OBJECTIVE} icon={Trash2} variant={ButtonVariant.GHOST} onclick={() => grid.removeObjective()} />
    {/if}
  {:else}
    <p class="muted">{ClassNarrativeText.NO_OBJECTIVES}</p>
  {/if}
  {#if missing.length > 0}
    <div class="block before" role="status">
      <p class="title">{ClassNarrativeText.BEFORE_DONE}</p>
      <ul>{#each missing as problem (problem)}<li>{NARRATIVE_DONE_TEXT[problem]}</li>{/each}</ul>
    </div>
  {/if}
  <p class="note">{ClassNarrativeText.OBJECTIVE_MONTH_NOTE}</p>
</aside>

<style lang="scss">
  .panel {
    display: flex;
    flex-direction: column;
    gap: var(--space-5);
    padding: var(--space-5) var(--space-6);
  }

  .block {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    font-size: var(--text-sm);
  }

  .before {
    padding-top: var(--space-4);
    border-top: 1px solid var(--color-border-subtle);

    ul {
      margin: 0;
      padding-left: var(--space-4);
      color: var(--color-warning);
    }
  }

  p {
    margin: 0;
  }

  .title {
    font-weight: 600;
  }

  .muted,
  .note {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .note {
    font-size: var(--text-xs);
  }
</style>
