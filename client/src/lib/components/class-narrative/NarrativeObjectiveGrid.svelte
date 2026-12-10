<script lang="ts">
  import { Trash2 } from "@lucide/svelte";
  import { tick, type Snippet } from "svelte";
  import { ActionsMenu, AddButton, IconButton, TextInput } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText } from "#lib/constants/class-narrative.ts";
  import type { ReportScale } from "#lib/constants/class-report.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { cellId, type ObjectiveGridState } from "#lib/stores/class-narrative-grid.svelte.ts";
  import { cellLabel, cellOptions, objectiveCode } from "#lib/utils/class-narrative-grid.ts";

  // The objectives of a monthly subject: the list with the full text of each, then a row for each student with a button for each level under each objective.
  // `legend` is the line between the list and the grid: what the buttons mean and how many students are marked.
  let { grid, scale, disabled, legend }: { grid: ObjectiveGridState; scale: ReportScale | null; disabled: boolean; legend?: Snippet } = $props();

  const options = $derived(cellOptions(scale, ClassNarrativeText.NOT_ASSESSED));
  const label = (level: number | undefined) => cellLabel(level, scale, ClassNarrativeText.NOT_ASSESSED, ClassNarrativeText.NO_LEVEL);

  async function onkey(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (!grid.key(event.key, disabled)) return;
    event.preventDefault();
    await tick();
    document.getElementById(cellId(grid.subjectId, grid.cell.row, grid.cell.col))?.focus();
  }
</script>

<section class="objectives" aria-labelledby="objectives-{grid.subjectId}">
  <div class="title-row">
    <h3 id="objectives-{grid.subjectId}">{ClassNarrativeText.OBJECTIVES}</h3>
    {#if !disabled && grid.objectives.length < LIMITS.REPORT_OBJECTIVES_MAX}<AddButton label={ClassNarrativeText.ADD_OBJECTIVE} onclick={() => grid.addObjective()} />{/if}
  </div>
  {#if grid.objectives.length === 0}
    <p class="muted">{ClassNarrativeText.NO_OBJECTIVES}</p>
  {:else}
    <ol class="list">
      {#each grid.objectives as row, col (row.id)}
        <li>
          <span class="code">{objectiveCode(col)}</span>
          {#if disabled}
            <span class="text">{row.text}</span>
          {:else}
            <div class="input">
              <TextInput id="objective-{grid.subjectId}-{row.id}" label="{ClassNarrativeText.OBJECTIVE} {objectiveCode(col)}" hideLabel placeholder={ClassNarrativeText.OBJECTIVE_PLACEHOLDER} maxlength={LIMITS.REPORT_OBJECTIVE_MAX} showCount value={row.text} oninput={(value) => grid.setTextAt(col, value)} />
            </div>
            <IconButton label="{ClassNarrativeText.REMOVE_OBJECTIVE} {objectiveCode(col)}" icon={Trash2} variant={ButtonVariant.GHOST} onclick={() => grid.removeAt(col)} />
          {/if}
        </li>
      {/each}
    </ol>
  {/if}
</section>

{#if grid.objectives.length > 0}
  {@render legend?.()}
  <div class="scroll">
    <table class="grid">
      <caption>{ClassNarrativeText.GRID_CAPTION}</caption>
      <thead>
        <tr>
          <th scope="col" class="name">{ClassNarrativeText.STUDENT}</th>
          {#each grid.objectives as row, col (row.id)}
            <th scope="col" class="head" title={row.text}>
              <span class="head-line">
                {objectiveCode(col)}
                {#if !disabled}
                  <ActionsMenu id="fill-{grid.subjectId}-{row.id}" label="{ClassNarrativeText.FILL_THE_REST} {objectiveCode(col)}" items={options.map((option) => ({ label: `${ClassNarrativeText.FILL_THE_REST_TO} ${option.word}`, action: () => grid.fillAt(col, option.level) }))} />
                {/if}
              </span>
            </th>
          {/each}
        </tr>
      </thead>
      <tbody>
        {#each grid.students as student, row (student.id)}
          <tr>
            <th scope="row" class="name">{student.full_name}</th>
            {#each grid.objectives as objective, col (objective.id)}
              {@const level = grid.levelAt(row, col)}
              <td>
                <div
                  role="radiogroup"
                  id={cellId(grid.subjectId, row, col)}
                  class="cell"
                  tabindex={grid.isSelected(row, col) ? 0 : -1}
                  aria-label="{student.full_name}, {objectiveCode(col)}: {label(level)}"
                  onfocus={() => grid.select({ row, col })}
                  onkeydown={onkey}
                >
                  {#each options as option (option.level)}
                    <button type="button" role="radio" tabindex="-1" aria-checked={level === option.level} aria-label={option.word} title={option.word} {disabled} onclick={() => grid.pick(row, col, option.level)}>{option.text}</button>
                  {/each}
                </div>
              </td>
            {/each}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{/if}

<style lang="scss">
  .objectives {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .title-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  h3 {
    margin: 0;
    font-family: var(--font-body);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
  }

  .list {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    max-width: 47.5rem;
    margin: 0;
    padding: 0;
    list-style: none;

    li {
      display: flex;
      align-items: flex-start;
      gap: var(--space-3);
      line-height: 1.55;
    }
  }

  .code {
    flex: none;
    width: 1.75rem;
    color: var(--color-primary);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .input {
    flex: 1;
    min-width: 0;
  }

  .list li:has(.input) .code {
    padding-top: var(--space-2);
  }

  .scroll {
    overflow-x: auto;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
  }

  .grid {
    width: 100%;
    border-collapse: separate;
    border-spacing: 0;
    font-size: var(--text-sm);

    caption {
      @include visually-hidden;
    }

    th,
    td {
      border-right: 1px solid var(--color-border-subtle);
      border-bottom: 1px solid var(--color-border-subtle);
    }

    tbody tr:last-child > * {
      border-bottom: 0;
    }

    thead th {
      padding: var(--space-2) var(--space-3);
      background: var(--color-accent);
      font-weight: 500;
      text-align: left;
    }
  }

  .name {
    position: sticky;
    left: 0;
    z-index: 1;
    min-width: 11.5rem;
    height: 3rem;
    padding: 0 var(--space-3);
    background: var(--color-surface-card);
    font-weight: 400;
    text-align: left;
    white-space: nowrap;
  }

  thead .name {
    height: auto;
    background: var(--color-accent);
  }

  .head {
    width: 9.5rem;
    font-variant-numeric: tabular-nums;
  }

  .head-line {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-1);
    min-height: 2rem;
  }

  td {
    height: 3rem;
    padding: 0 var(--space-2);
    text-align: center;
  }

  .cell {
    display: inline-flex;
    gap: 2px;
    padding: 2px;
    border-radius: var(--radius-md);
    background: var(--color-accent);

    &:focus-visible {
      @include focus-ring;
    }

    button {
      width: 2rem;
      height: 1.75rem;
      border: 0;
      border-radius: var(--radius-sm);
      background: transparent;
      color: var(--color-text-muted);
      font: inherit;
      font-variant-numeric: tabular-nums;
      cursor: pointer;

      &[aria-checked="true"] {
        background: var(--color-surface-card);
        color: var(--color-primary);
        font-weight: 600;
        box-shadow: var(--shadow-sm);
      }

      &:disabled {
        cursor: default;
      }
    }
  }
</style>
