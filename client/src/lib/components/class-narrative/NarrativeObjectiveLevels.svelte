<script lang="ts">
  import { ChevronLeft, ChevronRight } from "@lucide/svelte";
  import { tick } from "svelte";
  import { ActionsMenu, Button, IconButton, Pagination } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText, NarrativeReaderText, ObjectiveView } from "#lib/constants/class-narrative.ts";
  import type { ReportScale } from "#lib/constants/class-report.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { cellId, type ObjectiveGridState } from "#lib/stores/class-narrative-grid.svelte.ts";
  import { cellLabel, cellLegend, cellOptions, objectiveCode, objectiveMarked } from "#lib/utils/class-narrative-grid.ts";

  // The Levels tab of a monthly subject: one objective at a time with every student and the three levels. The arrows move between students (up, down)
  // and objectives (left, right), so a separate objective rail is not needed.
  let { grid, scale, disabled }: { grid: ObjectiveGridState; scale: ReportScale | null; disabled: boolean } = $props();

  const options = $derived(cellOptions(scale));
  const col = $derived(grid.cell.col);
  const current = $derived(grid.objectives[col]);
  const marked = $derived(current ? objectiveMarked(current, grid.students) : null);
  const label = (level: number | undefined) => cellLabel(level, scale, ClassNarrativeText.NO_LEVEL);

  async function onkey(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (!grid.key(event.key, disabled)) return;
    event.preventDefault();
    await tick();
    document.getElementById(cellId(grid.subjectId, grid.cell.row, grid.cell.col))?.focus();
  }
</script>

{#if grid.objectives.length === 0}
  <div class="empty">
    <p>{ClassNarrativeText.WRITE_FIRST}</p>
    <Button label={ClassNarrativeText.TAB_OBJECTIVES} variant={ButtonVariant.OUTLINE} onclick={() => grid.setView(ObjectiveView.OBJECTIVES)} />
  </div>
{:else}
  {#if current && marked}
    <section class="objective" aria-labelledby="objective-now-{grid.subjectId}">
        <div class="objective-head">
          <div class="objective-titles">
            <span class="kicker">{ClassNarrativeText.OBJECTIVE} {col + 1} {NarrativeReaderText.OF} {grid.objectives.length}</span>
            <h3 id="objective-now-{grid.subjectId}"><span class="code">{objectiveCode(col)}</span> {current.text || ClassNarrativeText.OBJECTIVE_PLACEHOLDER}</h3>
          </div>
          <div class="arrows">
            <IconButton label={ClassNarrativeText.PREVIOUS_OBJECTIVE} icon={ChevronLeft} variant={ButtonVariant.OUTLINE} disabled={grid.previousCol === null} onclick={() => grid.previousCol !== null && grid.selectObjective(grid.previousCol)} />
            <IconButton label={ClassNarrativeText.NEXT_OBJECTIVE} icon={ChevronRight} variant={ButtonVariant.OUTLINE} disabled={grid.nextCol === null} onclick={() => grid.nextCol !== null && grid.selectObjective(grid.nextCol)} />
          </div>
        </div>

        <div class="legend">
          <span>{cellLegend(scale)}</span>
          <span class="legend-end">
            <span class="tally">{marked.marked} {NarrativeReaderText.OF} {marked.total} {ClassNarrativeText.MARKED}</span>
            {#if !disabled}
              <ActionsMenu id="everyone-{grid.subjectId}-{current.id}" label="{ClassNarrativeText.SET_EVERYONE_FOR} {objectiveCode(col)}" text={ClassNarrativeText.SET_EVERYONE} items={options.map((option) => ({ label: `${ClassNarrativeText.EVERYONE_TO} ${option.word}`, action: () => grid.setEveryoneAt(col, option.level) }))} />
            {/if}
          </span>
        </div>

        <div class="frame">
        <ul class="students" aria-label={ClassNarrativeText.GRID_CAPTION}>
          {#each grid.slice.rows as student, index (student.id)}
            {@const row = grid.slice.start - 1 + index}
            {@const level = grid.levelAt(row, col)}
            <li>
              <span class="name" class:unmarked={level === undefined}>{student.full_name}</span>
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
            </li>
          {/each}
        </ul>
        {#if grid.slice.totalPages > 1 || grid.students.length > 10}
          <div class="foot">
            <Pagination id="levels-{grid.subjectId}" slice={grid.slice} pageSize={grid.pageSize} onpage={(page) => grid.goTo(page)} onpagesize={(size) => grid.setPageSize(size)} />
          </div>
        {/if}
        </div>

    </section>
  {/if}
{/if}

<style lang="scss">
  .empty {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-3);
    padding: var(--space-5) var(--space-6) var(--space-6);
    color: var(--color-text-muted);

    p {
      margin: 0;
    }
  }

  .code {
    flex: none;
    color: var(--color-primary);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .objective {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    min-width: 0;
    padding: var(--space-5) var(--space-6) var(--space-6);
  }

  .objective-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-4);
  }

  .objective-titles {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .kicker {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-variant-numeric: tabular-nums;
  }

  h3 {
    margin: 0;
    font-family: var(--font-body);
    font-size: var(--text-base);
    font-weight: 600;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }

  .arrows {
    display: flex;
    flex: none;
    gap: var(--space-2);
  }

  .legend {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-2) var(--space-3);
    border-radius: var(--radius-md);
    background: var(--color-accent);
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  .legend-end {
    display: flex;
    align-items: center;
    gap: var(--space-3);
  }

  .tally {
    font-variant-numeric: tabular-nums;
  }

  // The students and their pages in one frame, the pages at its foot as under a table.
  .frame {
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
  }

  .foot {
    padding: var(--space-2) var(--space-4);
    border-top: 1px solid var(--color-border-subtle);
  }

  .students {
    margin: 0;
    font-size: var(--text-sm);
    padding: 0;
    list-style: none;

    li {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-4);
      min-height: 3rem;
      padding: 0 var(--space-3) 0 var(--space-4);
      border-bottom: 1px solid var(--color-border-subtle);

      &:last-child {
        border-bottom: 0;
      }
    }
  }

  .name {
    min-width: 0;
    overflow-wrap: anywhere;

    &.unmarked {
      color: var(--color-text-muted);
    }
  }

  .cell {
    display: inline-flex;
    flex: none;
    gap: 2px;
    padding: 2px;
    border-radius: var(--radius-md);
    background: var(--color-accent);

    &:focus-visible {
      @include focus-ring;
    }

    button {
      width: 3.5rem;
      height: 2rem;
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
