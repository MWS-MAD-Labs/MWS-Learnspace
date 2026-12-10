<script lang="ts" generics="T">
  import { ArrowDown, ArrowUp, ChevronsUpDown } from "@lucide/svelte";
  import type { Snippet } from "svelte";
  import { SortDirection, TableAlignment, type TableColumn } from "#lib/constants/ui.ts";
  import type { SortState } from "#lib/utils/table.ts";

  type Props = {
    columns: readonly TableColumn[];
    rows: readonly T[];
    rowKey: (row: T) => string;
    // Read by screen readers only.
    caption: string;
    cell: Snippet<[T, TableColumn, number]>;
    header?: Snippet<[TableColumn]>;
    rowClass?: (row: T) => string | undefined;
    sort?: SortState;
    onsort?: (key: string) => void;
    // Rows become cards below 768px. Wide tables, such as a recap matrix, scroll sideways instead.
    stackOnMobile?: boolean;
    // The first column stays at the left while the rest scrolls sideways: for a table with many columns, such as every student against every subject.
    stickyFirst?: boolean;
    // Below the rows inside the same frame, such as Pagination.
    footer?: Snippet;
  };

  let { columns, rows, rowKey, caption, cell, header, rowClass, sort = null, onsort, stackOnMobile = true, stickyFirst = false, footer }: Props = $props();

  const ariaSort = (column: TableColumn) =>
    column.sortable ? (sort?.key === column.key ? sort.direction : "none") : undefined;
</script>

<div class="table-frame">
<div class="table-wrap">
  <table class:stack={stackOnMobile} class:sticky-first={stickyFirst}>
    <caption>{caption}</caption>
    <thead>
      <tr>
        {#each columns as column (column.key)}
          <th scope="col" aria-sort={ariaSort(column)} aria-label={column.accessibleLabel} style:width={column.width} class:align-center={column.align === TableAlignment.CENTER} class:align-right={column.align === TableAlignment.RIGHT}>
            {#if header}
              {@render header(column)}
            {:else if column.sortable && onsort}
              <button type="button" class="sort" onclick={() => onsort(column.key)}>
                {column.label}
                <span class="sort-icon" aria-hidden="true">
                  {#if sort?.key !== column.key}
                    <ChevronsUpDown size={14} />
                  {:else if sort.direction === SortDirection.ASC}
                    <ArrowUp size={14} />
                  {:else}
                    <ArrowDown size={14} />
                  {/if}
                </span>
              </button>
            {:else}
              {#if column.sublabel}
                <span>{column.label}</span>
                <span class="sublabel">{column.sublabel}</span>
              {:else}
                {column.label}
              {/if}
            {/if}
          </th>
        {/each}
      </tr>
    </thead>
    <tbody>
      {#each rows as row, index (rowKey(row))}
        <tr class={rowClass?.(row)}>
          {#each columns as column (column.key)}
            <td data-label={column.label} class:align-center={column.align === TableAlignment.CENTER} class:align-right={column.align === TableAlignment.RIGHT}>{@render cell(row, column, index)}</td>
          {/each}
        </tr>
      {/each}
    </tbody>
  </table>
</div>
{#if footer}<div class="table-foot">{@render footer()}</div>{/if}
</div>

<style lang="scss">
  .table-frame {
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
  }

  .table-wrap {
    overflow-x: auto;
  }

  .table-foot {
    padding: var(--space-3) var(--space-4);
    border-top: 1px solid var(--color-border-subtle);
  }

  table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--text-sm);
  }

  caption {
    @include visually-hidden;
  }

  th {
    height: 2.5rem;
    padding: 0 var(--space-4);
    background: var(--color-surface-sunken);
    color: var(--color-text-muted);
    font-weight: 500;
    text-align: left;
    white-space: nowrap;
  }

  .sort {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    padding: 0;
    border: none;
    border-radius: var(--radius-sm);
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;

    &:hover {
      color: var(--color-text);
    }

    &:focus-visible {
      @include focus-ring;
    }
  }

  .sort-icon {
    display: inline-flex;
  }

  .sublabel {
    display: block;
    color: var(--color-text);
    font-size: var(--text-xs);
  }

  .sticky-first {
    th:first-child,
    td:first-child {
      position: sticky;
      left: 0;
      z-index: 1;
      box-shadow: 1px 0 0 var(--color-border-subtle);
    }

    td:first-child {
      background: var(--color-surface-card);
    }
  }

  td {
    padding: var(--space-3) var(--space-4);
    border-top: 1px solid var(--color-border-subtle);
  }

  .align-center {
    text-align: center;
  }

  .align-right {
    text-align: right;
  }

  tbody tr {
    @include transition(background-color);

    &:hover {
      background: var(--color-accent);
    }
  }

  // A row that is over, such as a past holiday: its text is quiet.
  tbody tr.past {
    color: var(--color-text-placeholder);
  }

  tbody tr.needs-attendance {
    box-shadow: inset 3px 0 0 var(--color-warning);
  }

  // Each row becomes a small card with the column name before each value.
  @include mobile {
    .stack {
      thead {
        @include visually-hidden;
      }

      tr {
        display: block;
        padding: var(--space-3) var(--space-4);
        border-top: 1px solid var(--color-border-subtle);

        &:first-child {
          border-top: none;
        }
      }

      td {
        display: flex;
        justify-content: space-between;
        gap: var(--space-3);
        padding: var(--space-1) 0;
        border-top: none;
        text-align: right;

        &::before {
          content: attr(data-label);
          color: var(--color-text-muted);
          font-weight: 600;
          text-align: left;
        }
      }
    }
  }
</style>
