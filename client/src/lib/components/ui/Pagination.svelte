<script lang="ts">
  import { PaginationText } from "#lib/constants/copy.ts";
  import { ButtonVariant, PageSize } from "#lib/constants/ui.ts";
  import type { PageSlice } from "#lib/utils/table.ts";
  import Button from "./Button.svelte";
  import Select from "./Select.svelte";

  type Props = {
    id: string;
    // Nothing shows while the list has no page yet.
    slice: Pick<PageSlice<unknown>, "page" | "totalPages" | "total" | "start" | "end"> | null;
    pageSize: PageSize;
    onpage: (page: number) => void;
    onpagesize: (size: PageSize) => void;
  };

  let { id, slice, pageSize, onpage, onpagesize }: Props = $props();

  // Only the number shows, as in the mockup; the hidden label names it Rows Per Page.
  const sizeOptions = Object.values(PageSize).map((size) => ({ value: size, label: size }));
</script>

{#if slice}
  <nav class="pagination" aria-label={PaginationText.NAVIGATION}>
    <p class="range" aria-live="polite">{slice.start} {PaginationText.TO} {slice.end} {PaginationText.OF} {slice.total}</p>
    <div class="controls">
      <div class="size">
        <Select id="{id}-size" label={PaginationText.PAGE_SIZE} options={sizeOptions} value={pageSize} hideLabel onchange={onpagesize} />
      </div>
      <div class="steps">
        <Button label={PaginationText.PREVIOUS} variant={ButtonVariant.OUTLINE} disabled={slice.page <= 1} onclick={() => onpage(slice.page - 1)} />
        <Button label={PaginationText.NEXT} variant={ButtonVariant.OUTLINE} disabled={slice.page >= slice.totalPages} onclick={() => onpage(slice.page + 1)} />
      </div>
    </div>
  </nav>
{/if}

<style lang="scss">
  .pagination {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .range {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .controls,
  .steps {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .controls {
    min-width: 0;
  }

  .steps {
    flex-shrink: 0;
  }

  .range {
    font-variant-numeric: tabular-nums;
  }

  .size {
    width: 4.5rem;
    min-width: 0;
    flex-shrink: 0;
  }

  .size :global(.field) {
    min-width: 0;
  }

  .size :global(.trigger) {
    width: 100%;
    min-width: 0;
  }
</style>
