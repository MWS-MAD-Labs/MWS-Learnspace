<script lang="ts">
  import { ChevronLeft, ChevronRight } from "@lucide/svelte";
  import { tick } from "svelte";
  import { ActionsMenu, Button, IconButton, Pagination } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText, NarrativeReaderText, ObjectiveView } from "#lib/constants/class-narrative.ts";
  import type { ReportScale } from "#lib/constants/class-report.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { cellId, type ObjectiveGridState } from "#lib/stores/class-narrative-grid.svelte.ts";
  import { cellLabel, cellLegend, cellOptions, objectiveCode, objectiveMarked } from "#lib/utils/class-narrative-grid.ts";

  // The Levels tab of a monthly subject: the objectives in a list at the left, and the one chosen at the right with every student and the three levels.
  // One objective at a time keeps the buttons wide however many objectives there are. The arrows move between students (up, down) and objectives (left, right).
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
  <div class="levels">
    <div class="rail">
      <div class="rail-head"><span>{ClassNarrativeText.OBJECTIVE_LIST}</span><span>{ClassNarrativeText.MARKED_HEAD}</span></div>
      <div class="options" role="listbox" aria-label={ClassNarrativeText.OBJECTIVES}>
        {#each grid.objectives as row, index (row.id)}
          {@const count = objectiveMarked(row, grid.students)}
          <button type="button" role="option" class="option" aria-selected={index === col} onclick={() => grid.selectObjective(index)}>
            <span class="code">{objectiveCode(index)}</span>
            <span class="clamp">{row.text || ClassNarrativeText.OBJECTIVE_PLACEHOLDER}</span>
            <span class="count" class:done={count.marked === count.total}>{count.marked}/{count.total}</span>
          </button>
        {/each}
      </div>
    </div>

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
          <Pagination id="levels-{grid.subjectId}" slice={grid.slice} pageSize={grid.pageSize} onpage={(page) => grid.goTo(page)} onpagesize={(size) => grid.setPageSize(size)} />
        {/if}

        <div class="foot">
          <span class="hint">{disabled ? "" : ClassNarrativeText.TYPE_HINT}</span>
          {#if grid.nextCol !== null}
            {@const next = grid.nextCol}
            <Button label="{ClassNarrativeText.NEXT}: {objectiveCode(next)}" variant={ButtonVariant.OUTLINE} onclick={() => grid.selectObjective(next)} />
          {/if}
        </div>
      </section>
    {/if}
  </div>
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

  .levels {
    display: grid;
    grid-template-columns: 18rem minmax(0, 1fr);
    align-items: stretch;

    @include below-desktop {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  .rail {
    display: flex;
    flex-direction: column;
    min-width: 0;
    border-right: 1px solid var(--color-border-subtle);

    @include below-desktop {
      border-right: 0;
      border-bottom: 1px solid var(--color-border-subtle);
    }
  }

  .rail-head {
    display: flex;
    justify-content: space-between;
    padding: var(--space-3) var(--space-4);
    border-bottom: 1px solid var(--color-border-subtle);
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 600;
  }

  .options {
    max-height: 40rem;
    overflow-y: auto;

    @include below-desktop {
      max-height: 16rem;
    }
  }

  .option {
    display: flex;
    gap: var(--space-2);
    width: 100%;
    box-sizing: border-box;
    padding: var(--space-3) var(--space-4) var(--space-3) calc(var(--space-4) - 3px);
    border: 0;
    border-bottom: 1px solid var(--color-border-subtle);
    border-left: 3px solid transparent;
    background: transparent;
    color: var(--color-text);
    font: inherit;
    text-align: left;
    cursor: pointer;

    &:hover {
      background: var(--color-accent);
    }

    &[aria-selected="true"] {
      border-left-color: var(--color-primary);
      background: var(--color-accent);
    }

    &:focus-visible {
      @include focus-ring;
    }
  }

  .code {
    flex: none;
    color: var(--color-primary);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .option .code {
    width: 1.5rem;
  }

  .clamp {
    display: -webkit-box;
    flex: 1;
    min-width: 0;
    overflow: hidden;
    font-size: var(--text-sm);
    line-height: 1.45;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
  }

  .count {
    flex: none;
    color: var(--color-warning);
    font-size: var(--text-xs);
    font-variant-numeric: tabular-nums;

    &.done {
      color: var(--color-success);
    }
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
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    max-width: 42.5rem;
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

  .students {
    margin: 0;
    font-size: var(--text-sm);
    padding: 0;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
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

  .foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .hint {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }
</style>
