<script lang="ts">
  import { Plus } from "@lucide/svelte";
  import { tick } from "svelte";
  import { IconButton } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText } from "#lib/constants/class-narrative.ts";
  import type { ReportScale } from "#lib/constants/class-report.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { cellId, type ObjectiveGridState } from "#lib/stores/class-narrative-grid.svelte.ts";
  import { cellBars, cellLabel, objectiveCode, tallyOf } from "#lib/utils/class-narrative-grid.ts";
  import { levelName } from "#lib/utils/class-narrative.ts";

  // The objectives of a monthly subject as a grid: the full text of each above, then a row for each student and a column for each objective.
  let { grid, scale, disabled }: { grid: ObjectiveGridState; scale: ReportScale | null; disabled: boolean } = $props();

  const label = (level: number | undefined) => cellLabel(level, scale, ClassNarrativeText.NOT_ASSESSED, ClassNarrativeText.NO_LEVEL);

  async function onkey(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (!grid.key(event.key, disabled)) return;
    event.preventDefault();
    await tick();
    document.getElementById(cellId(grid.subjectId, grid.cell.row, grid.cell.col))?.focus();
  }
</script>

{#if grid.objectives.length > 0}
  <ol class="list" aria-label={ClassNarrativeText.OBJECTIVES}>
    {#each grid.objectives as row, col (row.id)}
      <li>
        <button type="button" class="line" class:chosen={grid.cell.col === col} onclick={() => grid.selectObjective(col)}>
          <span class="code">{objectiveCode(col)}</span>
          <span class="text" class:muted={row.text.trim() === ""}>{row.text.trim() === "" ? ClassNarrativeText.OBJECTIVE_EMPTY : row.text}</span>
        </button>
      </li>
    {/each}
  </ol>
{/if}

<div class="scroll">
  <table class="grid">
    <caption>{ClassNarrativeText.GRID_CAPTION}</caption>
    <thead>
      <tr>
        <th scope="col" class="name">{ClassNarrativeText.STUDENT} <span class="meta">{grid.students.length}</span></th>
        {#each grid.objectives as row, col (row.id)}
          <th scope="col" class="head" class:chosen={grid.cell.col === col} title={row.text}>
            <button type="button" class="head-button" onclick={() => grid.selectObjective(col)}>
              <span class="code">{objectiveCode(col)}</span>
              <span class="clamp">{row.text.trim() === "" ? ClassNarrativeText.OBJECTIVE_EMPTY : row.text}</span>
            </button>
          </th>
        {/each}
        <th scope="col" class="add">
          {#if !disabled && grid.objectives.length < LIMITS.REPORT_OBJECTIVES_MAX}
            <IconButton label={ClassNarrativeText.ADD_OBJECTIVE} icon={Plus} variant={ButtonVariant.GHOST} onclick={() => grid.addObjective()} />
          {/if}
        </th>
      </tr>
    </thead>
    <tbody>
      {#each grid.students as student, row (student.id)}
        <tr>
          <th scope="row" class="name"><span class="meta number">{row + 1}</span>{student.full_name}</th>
          {#each grid.objectives as objective, col (objective.id)}
            {@const level = grid.levelAt(row, col)}
            <td class:empty={level === undefined} class:chosen-column={grid.cell.col === col}>
              <button
                type="button"
                id={cellId(grid.subjectId, row, col)}
                class="cell"
                class:selected={grid.isSelected(row, col)}
                tabindex={grid.isSelected(row, col) ? 0 : -1}
                aria-label="{student.full_name}, {objectiveCode(col)}: {label(level)}"
                onclick={() => grid.select({ row, col })}
                onfocus={() => grid.select({ row, col })}
                onkeydown={onkey}
              >
                <span class="bars" data-level={cellBars(level)} aria-hidden="true"><i></i><i></i><i></i></span>
                <span class="word">{label(level)}</span>
              </button>
            </td>
          {/each}
          <td></td>
        </tr>
      {/each}
    </tbody>
    {#if grid.objectives.length > 0 && grid.students.length > 0}
      <tfoot>
        <tr>
          <th scope="row" class="name">{ClassNarrativeText.COUNT}</th>
          {#each grid.objectives as objective (objective.id)}
            {@const tally = tallyOf(objective, grid.students)}
            <td class="meta" title={tally.levels.map((count, index) => `${levelName(scale, index + 1)}: ${count}`).join(", ")}>{tally.levels.join(" · ")}{tally.notAssessed > 0 ? ` · ${tally.notAssessed} ${ClassNarrativeText.NOT_ASSESSED_SHORT}` : ""}</td>
          {/each}
          <td></td>
        </tr>
      </tfoot>
    {/if}
  </table>
</div>

<style lang="scss">
  .list {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    margin: 0 0 var(--space-3);
    padding: 0;
    list-style: none;
  }

  .line {
    display: flex;
    gap: var(--space-3);
    align-items: baseline;
    width: 100%;
    padding: var(--space-1) var(--space-2);
    border: 0;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-sm);
    line-height: 1.5;
    text-align: left;
    cursor: pointer;
    @include transition(background-color);

    &:hover {
      background: var(--color-surface-sunken);
    }

    &.chosen {
      background: var(--color-primary-soft);
    }

    &:focus-visible {
      @include focus-ring;
    }
  }

  .code {
    flex: none;
    width: 1.75rem;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-variant-numeric: tabular-nums;
  }

  .muted {
    color: var(--color-text-muted);
  }

  .scroll {
    overflow-x: auto;
    border-top: 1px solid var(--color-border-subtle);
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
      height: 2.5rem;
      padding: 0 var(--space-3);
      border-right: 1px solid var(--color-border-subtle);
      border-bottom: 1px solid var(--color-border-subtle);
      white-space: nowrap;
    }

    thead th {
      position: sticky;
      top: 0;
      z-index: 1;
      height: auto;
      padding: var(--space-2) var(--space-3);
      background: var(--color-surface-page);
      text-align: left;
      vertical-align: top;
      white-space: normal;
    }
  }

  .name {
    position: sticky;
    left: 0;
    z-index: 2;
    min-width: 12rem;
    background: var(--color-surface);
    font-weight: 400;
    text-align: left;

    thead & {
      z-index: 3;
      background: var(--color-surface-page);
      color: var(--color-text-muted);
      font-weight: 600;
    }
  }

  .meta {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-variant-numeric: tabular-nums;
  }

  .number {
    display: inline-block;
    width: 1.5rem;
  }

  .head {
    width: 13.75rem;
    min-width: 13.75rem;
    max-width: 13.75rem;

    &.chosen {
      background: var(--color-primary-soft);
      box-shadow: inset 0 -2px 0 var(--color-primary);
    }
  }

  .head-button {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    width: 100%;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-sm);
    font-weight: 600;
    line-height: 1.4;
    text-align: left;
    cursor: pointer;

    &:focus-visible {
      @include focus-ring;
    }
  }

  .clamp {
    display: -webkit-box;
    overflow: hidden;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
  }

  .add {
    min-width: 3rem;
    vertical-align: middle;
  }

  td.empty {
    background: var(--color-warning-soft);
  }

  td.chosen-column:not(.empty) {
    background: var(--color-surface-page);
  }

  .cell {
    display: flex;
    gap: var(--space-2);
    align-items: center;
    width: 100%;
    height: 100%;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--color-text);
    font: inherit;
    cursor: pointer;

    &.selected {
      box-shadow: 0 0 0 2px var(--color-primary);
      border-radius: var(--radius-sm);
    }

    &:focus-visible {
      outline: none;
      box-shadow: 0 0 0 2px var(--color-primary);
      border-radius: var(--radius-sm);
    }
  }

  .empty .word {
    color: var(--color-warning);
  }

  // Three bars that rise with the level; not assessed and empty fill none.
  .bars {
    display: inline-flex;
    gap: 2px;
    align-items: flex-end;
    height: 0.75rem;

    i {
      width: 3px;
      border-radius: 1px;
      background: var(--color-border);

      &:nth-child(1) {
        height: 0.3125rem;
      }

      &:nth-child(2) {
        height: 0.5rem;
      }

      &:nth-child(3) {
        height: 0.75rem;
      }
    }

    &[data-level="1"] i:nth-child(-n + 1),
    &[data-level="2"] i:nth-child(-n + 2),
    &[data-level="3"] i:nth-child(-n + 3) {
      background: var(--color-primary);
    }
  }
</style>
